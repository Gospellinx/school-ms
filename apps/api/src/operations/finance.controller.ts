import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { computePayslip } from '@school-ms/core';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Principal } from '../auth/auth.types';
import { CurrentUser, LEADERSHIP, Roles } from '../auth/decorators';
import { todayInLagos } from '../common/access';
import { found, parse, uuidParam } from '../common/validation';
import { DbService } from '../db/db.service';
import { ledgerEntries, payrollRuns, payslips, staff, staffPay } from '../db/schema';
import { PlanService } from '../billing/plan.service';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const entrySchema = z.object({
  kind: z.enum(['income', 'expense']),
  category: z.string().trim().min(2).max(60),
  amountKobo: z.number().int().min(1).max(10_000_000_000),
  occurredOn: isoDate,
  description: z.string().trim().max(300).optional(),
  method: z.enum(['cash', 'transfer', 'pos', 'cheque', 'other']).optional(),
  reference: z.string().trim().max(80).optional(),
});
const rangeSchema = z.object({ from: isoDate.optional(), to: isoDate.optional() });
const payLine = z.object({ name: z.string().trim().min(1).max(40), amountKobo: z.number().int().min(0).max(1_000_000_000) });
const paySchema = z.object({
  baseKobo: z.number().int().min(0).max(1_000_000_000),
  allowances: z.array(payLine).max(10).default([]),
  deductions: z.array(payLine).max(10).default([]),
  bankName: z.string().trim().max(60).nullable().optional(),
  accountNumber: z.string().trim().regex(/^\d{10}$/, 'Use the 10-digit NUBAN').nullable().optional(),
  accountName: z.string().trim().max(80).nullable().optional(),
});
const monthSchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM') });

/** Suggested expense categories for a Nigerian private school. People can type their own too. */
export const EXPENSE_CATEGORIES = ['Salaries', 'Diesel and power', 'Maintenance and repairs', 'Teaching materials', 'Food and kitchen', 'Transport and fuel', 'Rent', 'Utilities and internet', 'Exams and registration (WAEC, NECO)', 'Marketing', 'Taxes and levies', 'Other'];
export const INCOME_CATEGORIES = ['Uniforms and books', 'Admission forms', 'Scratch cards', 'Donations', 'Other'];

/** Income and expenses beyond fees, with a monthly profit view. Fee payments are counted from Fees. */
@Roles(...LEADERSHIP)
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly dbs: DbService,
    private readonly plans: PlanService,
  ) {}

  @Get('categories')
  categories() {
    return { expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES };
  }

  @Get('ledger')
  ledger(@CurrentUser() u: Principal, @Query() q: unknown) {
    const r = parse(rangeSchema, q);
    return this.dbs.withSchool(u.schoolId, (tx) =>
      tx
        .select()
        .from(ledgerEntries)
        .where(and(r.from ? gte(ledgerEntries.occurredOn, r.from) : undefined, r.to ? lte(ledgerEntries.occurredOn, r.to) : undefined))
        .orderBy(desc(ledgerEntries.occurredOn), desc(ledgerEntries.createdAt))
        .limit(500),
    );
  }

  @Post('ledger')
  async add(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(entrySchema, body);
    await this.plans.assertModule(u.schoolId, 'operations');
    if (input.occurredOn > todayInLagos()) throw new BadRequestException('The date cannot be in the future');
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx.insert(ledgerEntries).values({ ...input, schoolId: u.schoolId, createdBy: u.staffId }).returning(),
    );
    return row;
  }

  @Delete('ledger/:id')
  async remove(@CurrentUser() u: Principal, @Param('id') id: string) {
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx
        .delete(ledgerEntries)
        .where(and(eq(ledgerEntries.id, parse(uuidParam, id)), eq(ledgerEntries.source, 'manual')))
        .returning({ id: ledgerEntries.id }),
    );
    if (!row) throw new NotFoundException('Entry not found (payroll entries are removed from Payroll)');
    return { deleted: true };
  }

  /** Month by month for a year: fees collected, other income, expenses and what is left. */
  @Get('summary')
  summary(@CurrentUser() u: Principal, @Query('year') yearRaw?: string) {
    const year = Number(yearRaw ?? todayInLagos().slice(0, 4));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new BadRequestException('Pick a year');
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const fees = await tx.execute(sql`
        select to_char(paid_at at time zone 'Africa/Lagos', 'YYYY-MM') as month, sum(amount_kobo)::bigint as kobo
        from payments where status = 'success' and paid_at is not null
          and extract(year from paid_at at time zone 'Africa/Lagos') = ${year}
        group by 1`);
      const ledger = await tx.execute(sql`
        select to_char(occurred_on, 'YYYY-MM') as month, kind, category, sum(amount_kobo)::bigint as kobo
        from ledger_entries where extract(year from occurred_on) = ${year}
        group by 1, 2, 3`);
      const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((m) => {
        const feeKobo = Number(fees.rows.find((r) => r.month === m)?.kobo ?? 0);
        const rows = ledger.rows.filter((r) => r.month === m);
        const otherIncomeKobo = rows.filter((r) => r.kind === 'income').reduce((s, r) => s + Number(r.kobo), 0);
        const expenseKobo = rows.filter((r) => r.kind === 'expense').reduce((s, r) => s + Number(r.kobo), 0);
        return { month: m, feeKobo, otherIncomeKobo, expenseKobo, netKobo: feeKobo + otherIncomeKobo - expenseKobo };
      });
      const byCategory = new Map<string, { kind: string; category: string; kobo: number }>();
      for (const r of ledger.rows) {
        const key = `${r.kind}|${r.category}`;
        const cur = byCategory.get(key) ?? { kind: String(r.kind), category: String(r.category), kobo: 0 };
        cur.kobo += Number(r.kobo);
        byCategory.set(key, cur);
      }
      const total = (k: keyof (typeof months)[number]) => months.reduce((s, m) => s + Number(m[k]), 0);
      return {
        year,
        months,
        categories: [...byCategory.values()].sort((a, b) => b.kobo - a.kobo),
        totals: { feeKobo: total('feeKobo'), otherIncomeKobo: total('otherIncomeKobo'), expenseKobo: total('expenseKobo'), netKobo: total('netKobo') },
      };
    });
  }
}

/** Monthly payroll: pay settings per staff member, payroll runs and payslips. */
@Controller('payroll')
export class PayrollController {
  constructor(
    private readonly dbs: DbService,
    private readonly plans: PlanService,
  ) {}

  @Roles('proprietor', 'admin')
  @Get('staff')
  staff(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const people = await tx.select({ id: staff.id, fullName: staff.fullName, role: staff.role }).from(staff).orderBy(asc(staff.fullName));
      const pay = await tx.select().from(staffPay);
      return people.map((p) => {
        const s = pay.find((x) => x.staffId === p.id);
        const slip = s ? computePayslip(s.baseKobo, s.allowances, s.deductions) : null;
        return { ...p, pay: s ?? null, grossKobo: slip?.grossKobo ?? 0, netKobo: slip?.netKobo ?? 0 };
      });
    });
  }

  @Roles('proprietor', 'admin')
  @Put('staff/:staffId')
  async setPay(@CurrentUser() u: Principal, @Param('staffId') staffId: string, @Body() body: unknown) {
    const input = parse(paySchema, body);
    await this.plans.assertModule(u.schoolId, 'operations');
    const id = parse(uuidParam, staffId);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [person] = await tx.select().from(staff).where(eq(staff.id, id));
      found(person, 'Staff member');
      const [row] = await tx
        .insert(staffPay)
        .values({ ...input, schoolId: u.schoolId, staffId: id })
        .onConflictDoUpdate({ target: staffPay.staffId, set: { ...input, updatedAt: new Date() } })
        .returning();
      return row;
    });
  }

  @Roles('proprietor', 'admin')
  @Get('runs')
  runs(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, (tx) => tx.select().from(payrollRuns).orderBy(desc(payrollRuns.month)));
  }

  /** Starts a month's payroll from everyone's pay settings. Staff with no salary set are left out. */
  @Roles('proprietor', 'admin')
  @Post('runs')
  async create(@CurrentUser() u: Principal, @Body() body: unknown) {
    const { month } = parse(monthSchema, body);
    await this.plans.assertModule(u.schoolId, 'operations');
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [dupe] = await tx.select().from(payrollRuns).where(eq(payrollRuns.month, month));
      if (dupe) throw new BadRequestException(`Payroll for ${month} already exists`);
      const pay = (await tx.select().from(staffPay)).filter((p) => p.baseKobo > 0);
      if (!pay.length) throw new BadRequestException('Set at least one staff member’s salary first');
      const slips = pay.map((p) => ({ staffId: p.staffId, ...computePayslip(p.baseKobo, p.allowances, p.deductions) }));
      const [run] = await tx
        .insert(payrollRuns)
        .values({
          schoolId: u.schoolId,
          month,
          grossKobo: slips.reduce((s, x) => s + x.grossKobo, 0),
          netKobo: slips.reduce((s, x) => s + x.netKobo, 0),
          createdBy: u.staffId,
        })
        .returning();
      await tx.insert(payslips).values(slips.map((s) => ({ ...s, schoolId: u.schoolId, runId: run.id })));
      return run;
    });
  }

  @Roles('proprietor', 'admin')
  @Get('runs/:id')
  run(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [run] = await tx.select().from(payrollRuns).where(eq(payrollRuns.id, parse(uuidParam, id)));
      found(run, 'Payroll');
      const slips = await tx
        .select({ slip: payslips, name: staff.fullName, role: staff.role, bankName: staffPay.bankName, accountNumber: staffPay.accountNumber, accountName: staffPay.accountName })
        .from(payslips)
        .innerJoin(staff, eq(staff.id, payslips.staffId))
        .leftJoin(staffPay, eq(staffPay.staffId, payslips.staffId))
        .where(eq(payslips.runId, run.id))
        .orderBy(asc(staff.fullName));
      return { run, payslips: slips.map((s) => ({ ...s.slip, name: s.name, role: s.role, bankName: s.bankName, accountNumber: s.accountNumber, accountName: s.accountName })) };
    });
  }

  /** Only the proprietor approves pay. Approved payslips become visible to staff. */
  @Roles('proprietor')
  @Post('runs/:id/approve')
  approve(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [run] = await tx
        .update(payrollRuns)
        .set({ status: 'approved', approvedAt: new Date() })
        .where(and(eq(payrollRuns.id, parse(uuidParam, id)), eq(payrollRuns.status, 'draft')))
        .returning();
      if (!run) throw new BadRequestException('Only a draft payroll can be approved');
      return run;
    });
  }

  /** Records that salaries went out: adds the total to the books as a Salaries expense. */
  @Roles('proprietor', 'admin')
  @Post('runs/:id/paid')
  paid(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [run] = await tx
        .update(payrollRuns)
        .set({ status: 'paid', paidAt: new Date() })
        .where(and(eq(payrollRuns.id, parse(uuidParam, id)), eq(payrollRuns.status, 'approved')))
        .returning();
      if (!run) throw new BadRequestException('Approve the payroll before marking it paid');
      await tx.insert(ledgerEntries).values({
        schoolId: u.schoolId,
        kind: 'expense',
        category: 'Salaries',
        amountKobo: run.netKobo,
        occurredOn: todayInLagos(),
        description: `Salaries for ${run.month}`,
        method: 'transfer',
        source: 'payroll',
        payrollRunId: run.id,
        createdBy: u.staffId,
      });
      return run;
    });
  }

  @Roles('proprietor', 'admin')
  @Delete('runs/:id')
  remove(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [run] = await tx
        .delete(payrollRuns)
        .where(and(eq(payrollRuns.id, parse(uuidParam, id)), eq(payrollRuns.status, 'draft')))
        .returning({ id: payrollRuns.id });
      if (!run) throw new BadRequestException('Only a draft payroll can be deleted');
      return { deleted: true };
    });
  }

  /** Any staff member's own payslips from approved or paid months. */
  @Get('my-payslips')
  mine(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const rows = await tx
        .select({ slip: payslips, month: payrollRuns.month, status: payrollRuns.status })
        .from(payslips)
        .innerJoin(payrollRuns, eq(payrollRuns.id, payslips.runId))
        .where(and(eq(payslips.staffId, u.staffId), inArray(payrollRuns.status, ['approved', 'paid'])))
        .orderBy(desc(payrollRuns.month));
      return rows.map((r) => ({ ...r.slip, month: r.month, status: r.status }));
    });
  }
}
