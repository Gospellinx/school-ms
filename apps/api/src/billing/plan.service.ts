import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { effectivePlan, EffectivePlan, PlanModule } from '@school-ms/core';
import { asc, eq, sql } from 'drizzle-orm';
import { todayInLagos } from '../common/access';
import { Db, Tx } from '../db/client';
import { DbService } from '../db/db.service';
import { plans, schools } from '../db/schema';

const MODULE_NAMES: Record<PlanModule, string> = {
  core: 'Results and records',
  fees: 'Fees and online payment',
  cbt: 'CBT tests',
  messaging: 'SMS, WhatsApp and email',
  operations: 'School operations',
  ai: 'AI features',
  autopilot: 'Autopilot',
  learning: 'Lessons, points and badges',
};

/** Which plan a school is on today, and the limits that come with it. */
@Injectable()
export class PlanService {
  constructor(private readonly dbs: DbService) {}

  list(db: Db | Tx = this.dbs.db) {
    return db.select().from(plans).orderBy(asc(plans.sortOrder));
  }

  async effective(schoolId: string, db: Db | Tx = this.dbs.db): Promise<EffectivePlan> {
    const [school] = await db.select().from(schools).where(eq(schools.id, schoolId));
    const all = await this.list(db);
    return effectivePlan(
      { planKey: school?.planKey ?? 'free', trialEndsAt: school?.trialEndsAt ?? null, paidUntil: school?.paidUntil ?? null },
      all,
      todayInLagos(),
    );
  }

  /** Stops a request with 402 when the school's plan does not include `module`. */
  async assertModule(schoolId: string, module: PlanModule, db?: Db | Tx) {
    const plan = await this.effective(schoolId, db);
    if (!plan.modules.includes(module)) {
      throw new HttpException(
        { message: `${MODULE_NAMES[module]} are not on your school's ${plan.key} plan. Upgrade on the Billing page to use them.`, module, plan: plan.key },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }
}

/**
 * Refuses to add students past the plan's limit (the free plan allows 50). Runs inside the
 * school's transaction so the count is the one being written to.
 */
export async function assertStudentRoom(tx: Tx, schoolId: string, adding: number) {
  if (adding <= 0) return;
  const [school] = await tx.select().from(schools).where(eq(schools.id, schoolId));
  const all = await tx.select().from(plans);
  const plan = effectivePlan(
    { planKey: school?.planKey ?? 'free', trialEndsAt: school?.trialEndsAt ?? null, paidUntil: school?.paidUntil ?? null },
    all,
    todayInLagos(),
  );
  if (plan.studentLimit === null) return;
  const res = await tx.execute(sql`select count(*)::int as n from students where class_id is not null`);
  const current = Number(res.rows[0]?.n ?? 0);
  if (current + adding > plan.studentLimit) {
    throw new HttpException(
      {
        message: `The ${plan.key} plan allows ${plan.studentLimit} students and you have ${current}. Upgrade on the Billing page to add more.`,
        limit: plan.studentLimit,
        current,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
