import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { nextTermEnd, partnerCommissionKobo, termBillKobo } from '@school-ms/core';
import { randomBytes } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import { todayInLagos } from '../common/access';
import { config } from '../common/config';
import { DbService } from '../db/db.service';
import { partners, plans, schools, staff, subscriptionInvoices } from '../db/schema';
import { PaystackClient } from '../fees/paystack.client';
import { PlanService } from './plan.service';

/** LearnPeak charging schools for their plan, one term at a time, through Paystack. */
@Injectable()
export class BillingService {
  constructor(
    private readonly dbs: DbService,
    private readonly plans: PlanService,
    private readonly paystack: PaystackClient,
  ) {}

  async studentCount(schoolId: string): Promise<number> {
    return this.dbs.withSchool(schoolId, async (tx) => {
      const r = await tx.execute(sql`select count(*)::int as n from students where class_id is not null`);
      return Number(r.rows[0]?.n ?? 0);
    });
  }

  /** The school's Billing page: current plan, prices with today's student numbers, and past bills. */
  async overview(schoolId: string) {
    const [plan, all, students] = await Promise.all([this.plans.effective(schoolId), this.plans.list(), this.studentCount(schoolId)]);
    const bills = await this.dbs.withSchool(schoolId, (tx) =>
      tx.select().from(subscriptionInvoices).where(eq(subscriptionInvoices.schoolId, schoolId)).orderBy(desc(subscriptionInvoices.createdAt)).limit(20),
    );
    const coversUntil = nextTermEnd(todayInLagos());
    return {
      plan,
      students,
      coversUntil,
      paystackReady: Boolean(config.paystack().secretKey),
      plans: all.map((p) => ({ ...p, termKobo: p.priceKobo ? termBillKobo(p.priceKobo, students) : 0 })),
      bills: bills.map(({ commissionKobo: _c, partnerId: _p, ...b }) => b),
    };
  }

  /** Creates this term's bill for a paid plan and returns the Paystack checkout link. */
  async checkout(schoolId: string, staffId: string, planKey: string) {
    const [plan] = await this.dbs.db.select().from(plans).where(eq(plans.key, planKey));
    if (!plan || plan.priceKobo <= 0) throw new BadRequestException('Pick a paid plan');
    const [school] = await this.dbs.db.select().from(schools).where(eq(schools.id, schoolId));
    const students = await this.studentCount(schoolId);
    const amountKobo = termBillKobo(plan.priceKobo, students);
    const [partner] = school.partnerId ? await this.dbs.db.select().from(partners).where(eq(partners.id, school.partnerId)) : [];
    const commissionKobo = partner && partner.status === 'active' ? partnerCommissionKobo(amountKobo, partner.commissionPct, school.createdAt, new Date()) : 0;
    const reference = `SUB-${randomBytes(6).toString('hex').toUpperCase()}`;
    const coversUntil = nextTermEnd(todayInLagos());
    const [payer] = await this.dbs.withSchool(schoolId, (tx) => tx.select().from(staff).where(eq(staff.id, staffId)));
    const [bill] = await this.dbs.withSchool(schoolId, (tx) =>
      tx
        .insert(subscriptionInvoices)
        .values({
          schoolId,
          planKey: plan.key,
          periodLabel: `${plan.name} plan to ${coversUntil}`,
          students,
          amountKobo,
          reference,
          coversUntil,
          partnerId: commissionKobo ? partner!.id : null,
          commissionKobo,
        })
        .returning(),
    );
    const tx = await this.paystack.initialize({
      email: payer?.email ?? school.email ?? `${school.slug}@${config.paystack().fallbackEmailDomain}`,
      amountKobo,
      reference,
      callbackUrl: `${config.portalUrl()}/admin/billing?reference=${reference}`,
      metadata: { purpose: 'subscription', school_id: schoolId, plan: plan.key },
    });
    return { bill, authorizationUrl: tx.authorization_url };
  }

  static isSubscriptionCharge(event: { data?: { metadata?: { purpose?: string } } }): boolean {
    return event.data?.metadata?.purpose === 'subscription';
  }

  /** Checks a payment with Paystack and, when it went through, switches the school onto the plan. */
  async confirm(schoolId: string, reference: string) {
    const [bill] = await this.dbs.withSchool(schoolId, (tx) => tx.select().from(subscriptionInvoices).where(eq(subscriptionInvoices.reference, reference)));
    if (!bill) throw new NotFoundException('Bill not found');
    if (bill.status === 'paid') return { status: 'paid' as const, bill };
    const t = await this.paystack.verify(reference);
    if (t.status !== 'success' || t.amount < bill.amountKobo) return { status: t.status, bill };
    return this.markPaid(schoolId, bill.id);
  }

  async markPaid(schoolId: string, billId: string) {
    const [bill] = await this.dbs.withSchool(schoolId, (tx) =>
      tx.update(subscriptionInvoices).set({ status: 'paid', paidAt: new Date() }).where(eq(subscriptionInvoices.id, billId)).returning(),
    );
    if (!bill) throw new NotFoundException('Bill not found');
    const [school] = await this.dbs.db.select().from(schools).where(eq(schools.id, schoolId));
    const paidUntil = school.paidUntil && school.paidUntil > bill.coversUntil ? school.paidUntil : bill.coversUntil;
    await this.dbs.db.update(schools).set({ planKey: bill.planKey, paidUntil }).where(eq(schools.id, schoolId));
    return { status: 'paid' as const, bill };
  }

  async handleWebhook(event: { event?: string; data?: { reference?: string; metadata?: { school_id?: string } } }) {
    if (event.event !== 'charge.success' || !event.data?.reference) return { handled: false };
    const schoolId = event.data.metadata?.school_id;
    if (!schoolId || !/^[0-9a-f-]{36}$/i.test(schoolId)) return { handled: false };
    try {
      const r = await this.confirm(schoolId, event.data.reference);
      return { handled: true, status: r.status };
    } catch (err) {
      if (err instanceof NotFoundException) return { handled: false };
      throw err;
    }
  }
}
