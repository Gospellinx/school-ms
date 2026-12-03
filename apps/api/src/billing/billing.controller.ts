import { Body, Controller, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { partnerCode } from '@school-ms/core';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Principal } from '../auth/auth.types';
import { CurrentUser, ForAudience, LEADERSHIP, Public, Roles } from '../auth/decorators';
import { parse, rethrowUnique, uuidParam } from '../common/validation';
import { DbService } from '../db/db.service';
import { partners, plans, schools, subscriptionInvoices } from '../db/schema';
import { BillingService } from './billing.service';
import { PlanService } from './plan.service';

const checkoutSchema = z.object({ planKey: z.string().min(1).max(40) });
const referenceParam = z.string().regex(/^SUB-[A-F0-9]+$/);

/** A school paying LearnPeak for its plan. */
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly plans: PlanService,
  ) {}

  /** Any staff member may see which plan is on (pages use it to show what is locked). */
  @Get('plan')
  plan(@CurrentUser() u: Principal) {
    return this.plans.effective(u.schoolId);
  }

  @Roles(...LEADERSHIP)
  @Get()
  overview(@CurrentUser() u: Principal) {
    return this.billing.overview(u.schoolId);
  }

  @Roles('proprietor', 'admin')
  @Post('checkout')
  checkout(@CurrentUser() u: Principal, @Body() body: unknown) {
    return this.billing.checkout(u.schoolId, u.staffId, parse(checkoutSchema, body).planKey);
  }

  @Roles(...LEADERSHIP)
  @Get('verify/:reference')
  verify(@CurrentUser() u: Principal, @Param('reference') reference: string) {
    return this.billing.confirm(u.schoolId, parse(referenceParam, reference));
  }
}

const partnerApplySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(20),
  company: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  /** Spam trap: people leave it empty. */
  website: z.string().max(0).optional(),
});

/** Public pages: the price list, partner sign-up and referral code check. No login. */
@Public()
@Controller('public')
export class PublicBillingController {
  constructor(private readonly dbs: DbService) {}

  @Get('plans')
  plans() {
    return this.dbs.db
      .select({ key: plans.key, name: plans.name, priceKobo: plans.priceKobo, studentLimit: plans.studentLimit, features: plans.features, highlighted: plans.highlighted })
      .from(plans)
      .orderBy(asc(plans.sortOrder));
  }

  @Post('partners')
  async apply(@Body() body: unknown) {
    const { website: _trap, ...input } = parse(partnerApplySchema, body);
    try {
      const [p] = await this.dbs.db
        .insert(partners)
        .values({ ...input, email: input.email.toLowerCase(), code: partnerCode(input.fullName), status: 'applied' })
        .returning({ id: partners.id, code: partners.code });
      return { received: true, code: p.code };
    } catch (err) {
      rethrowUnique(err, 'That email has already applied. We will be in touch.');
    }
  }

  @Get('partners/:code')
  async referral(@Param('code') code: string) {
    const [p] = await this.dbs.db.select().from(partners).where(eq(partners.code, code.toUpperCase().slice(0, 20)));
    if (!p || p.status !== 'active') throw new NotFoundException('That referral code is not active');
    return { code: p.code, name: p.company || p.fullName };
  }
}

const planEditSchema = z.object({
  name: z.string().min(2).max(40).optional(),
  priceKobo: z.number().int().min(0).max(100_000_00).optional(),
  studentLimit: z.number().int().min(1).max(100_000).nullable().optional(),
  features: z.array(z.string().min(2).max(120)).max(15).optional(),
  highlighted: z.boolean().optional(),
});
const schoolPlanSchema = z.object({
  planKey: z.string().min(1).max(40),
  trialEndsAt: z.string().datetime().nullable().optional(),
  paidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
const partnerEditSchema = z.object({
  status: z.enum(['applied', 'active', 'paused']).optional(),
  commissionPct: z.number().int().min(0).max(100).optional(),
});
const partnerCreateSchema = partnerApplySchema.omit({ website: true }).extend({ commissionPct: z.number().int().min(0).max(100).default(30) });

/** The super admin's side: prices, each school's plan, bills and partners. */
@ForAudience('platform')
@Controller('platform')
export class PlatformBillingController {
  constructor(
    private readonly dbs: DbService,
    private readonly billing: BillingService,
    private readonly plans: PlanService,
  ) {}

  @Get('plans')
  list() {
    return this.plans.list();
  }

  @Patch('plans/:key')
  async edit(@Param('key') key: string, @Body() body: unknown) {
    const input = parse(planEditSchema, body);
    const [row] = await this.dbs.db.update(plans).set({ ...input, updatedAt: new Date() }).where(eq(plans.key, key)).returning();
    if (!row) throw new NotFoundException('Plan not found');
    return row;
  }

  /** Every school's plan, trial and payment state, with this term's bill at today's student numbers. */
  @Get('subscriptions')
  async subscriptions() {
    const all = await this.dbs.db.select().from(schools).orderBy(asc(schools.name));
    const planRows = await this.plans.list();
    const bills = await this.dbs.db.select().from(subscriptionInvoices).orderBy(desc(subscriptionInvoices.createdAt));
    const out = [];
    for (const s of all) {
      const [plan, students] = await Promise.all([this.plans.effective(s.id), this.billing.studentCount(s.id)]);
      const mine = bills.filter((b) => b.schoolId === s.id);
      const price = planRows.find((p) => p.key === (plan.key === 'trial' ? 'plus' : plan.key))?.priceKobo ?? 0;
      out.push({
        id: s.id,
        name: s.name,
        slug: s.slug,
        planKey: s.planKey,
        plan,
        students,
        termKobo: price * students,
        paidKobo: mine.filter((b) => b.status === 'paid').reduce((t, b) => t + b.amountKobo, 0),
        lastBill: mine[0] ?? null,
        partnerId: s.partnerId,
      });
    }
    return out;
  }

  @Patch('schools/:id/plan')
  async setPlan(@Param('id') id: string, @Body() body: unknown) {
    const input = parse(schoolPlanSchema, body);
    if (input.planKey !== 'trial') {
      const [p] = await this.dbs.db.select().from(plans).where(eq(plans.key, input.planKey));
      if (!p) throw new NotFoundException('Plan not found');
    }
    const [row] = await this.dbs.db
      .update(schools)
      .set({
        planKey: input.planKey,
        trialEndsAt: input.trialEndsAt === undefined ? undefined : input.trialEndsAt ? new Date(input.trialEndsAt) : null,
        paidUntil: input.paidUntil,
      })
      .where(eq(schools.id, parse(uuidParam, id)))
      .returning({ id: schools.id, planKey: schools.planKey, trialEndsAt: schools.trialEndsAt, paidUntil: schools.paidUntil });
    if (!row) throw new NotFoundException('School not found');
    return row;
  }

  /** Marks a bill paid by bank transfer (outside Paystack). */
  @Post('subscriptions/:billId/paid')
  async markPaid(@Param('billId') billId: string) {
    const [bill] = await this.dbs.db.select().from(subscriptionInvoices).where(eq(subscriptionInvoices.id, parse(uuidParam, billId)));
    if (!bill) throw new NotFoundException('Bill not found');
    return this.billing.markPaid(bill.schoolId, bill.id);
  }

  @Get('partners')
  async partners() {
    const rows = await this.dbs.db.select().from(partners).orderBy(desc(partners.createdAt));
    const referred = await this.dbs.db.execute(sql`select partner_id, count(*)::int as n from schools where partner_id is not null group by partner_id`);
    const earned = await this.dbs.db.execute(
      sql`select partner_id, coalesce(sum(commission_kobo), 0)::bigint as kobo from subscription_invoices where status = 'paid' and partner_id is not null group by partner_id`,
    );
    const n = new Map(referred.rows.map((r) => [String(r.partner_id), Number(r.n)]));
    const k = new Map(earned.rows.map((r) => [String(r.partner_id), Number(r.kobo)]));
    return rows.map((p) => ({ ...p, schools: n.get(p.id) ?? 0, commissionEarnedKobo: k.get(p.id) ?? 0 }));
  }

  @Post('partners')
  async createPartner(@Body() body: unknown) {
    const input = parse(partnerCreateSchema, body);
    try {
      const [p] = await this.dbs.db
        .insert(partners)
        .values({ ...input, email: input.email.toLowerCase(), code: partnerCode(input.fullName), status: 'active' })
        .returning();
      return p;
    } catch (err) {
      rethrowUnique(err, 'A partner with that email already exists');
    }
  }

  @Patch('partners/:id')
  async editPartner(@Param('id') id: string, @Body() body: unknown) {
    const [p] = await this.dbs.db.update(partners).set(parse(partnerEditSchema, body)).where(eq(partners.id, parse(uuidParam, id))).returning();
    if (!p) throw new NotFoundException('Partner not found');
    return p;
  }
}
