import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { CONSENT_PURPOSES, ConsentPurpose, PRIVACY_NOTICE_VERSION } from '@school-ms/core';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { ParentPrincipal, Principal } from '../auth/auth.types';
import { CurrentUser, ForAudience, LEADERSHIP, Public, Roles } from '../auth/decorators';
import { found, parse, uuidParam } from '../common/validation';
import { Tx } from '../db/client';
import { DbService } from '../db/db.service';
import { attendanceRecords, consents, dataRequests, guardians, invoices, payments, schools, studentGuardians, students } from '../db/schema';

const purposes = Object.keys(CONSENT_PURPOSES) as ConsentPurpose[];
const consentSchema = z.object({
  data_processing: z.literal(true, { errorMap: () => ({ message: 'The school needs this to keep your child’s records' }) }),
  ai_features: z.boolean(),
  messages: z.boolean(),
});
const requestSchema = z.object({ kind: z.enum(['copy', 'correction', 'deletion']), details: z.string().trim().max(1000).optional() });
const resolveSchema = z.object({ status: z.enum(['done', 'declined']), response: z.string().trim().min(2).max(1000) });
const slugParam = z.string().regex(/^[a-z0-9-]{2,40}$/);

/** The newest answer per purpose for one person. */
async function latest(tx: Tx, subjectType: string, subjectId: string) {
  const rows = await tx
    .select()
    .from(consents)
    .where(and(eq(consents.subjectType, subjectType), eq(consents.subjectId, subjectId)))
    .orderBy(desc(consents.createdAt));
  const out: Partial<Record<ConsentPurpose, { granted: boolean; version: string; at: Date }>> = {};
  for (const r of rows) if (!(r.purpose in out)) out[r.purpose as ConsentPurpose] = { granted: r.granted, version: r.version, at: r.createdAt };
  return out;
}

/** Everything the school holds about a family, for a copy request under the NDPA. */
async function familyExport(tx: Tx, guardianId: string) {
  const [g] = await tx.select().from(guardians).where(eq(guardians.id, guardianId));
  const kids = await tx
    .select({ s: students })
    .from(studentGuardians)
    .innerJoin(students, eq(students.id, studentGuardians.studentId))
    .where(eq(studentGuardians.guardianId, guardianId));
  const ids = kids.map((k) => k.s.id);
  const bills = ids.length ? await tx.select().from(invoices).where(inArray(invoices.studentId, ids)) : [];
  const paid = bills.length ? await tx.select().from(payments).where(inArray(payments.invoiceId, bills.map((b) => b.id))) : [];
  const days = ids.length ? await tx.select().from(attendanceRecords).where(inArray(attendanceRecords.studentId, ids)) : [];
  return {
    exportedAt: new Date().toISOString(),
    parent: g ? { fullName: g.fullName, phone: g.phone, email: g.email, preferredChannel: g.preferredChannel } : null,
    children: kids.map(({ s }) => ({
      admissionNumber: s.admissionNumber,
      firstName: s.firstName,
      lastName: s.lastName,
      otherNames: s.otherNames,
      gender: s.gender,
      dateOfBirth: s.dateOfBirth,
      bills: bills.filter((b) => b.studentId === s.id).map((b) => ({ id: b.id, totalKobo: b.totalKobo, paidKobo: b.paidKobo, status: b.status })),
      attendanceDays: days.filter((d) => d.studentId === s.id).length,
    })),
    payments: paid.map((p) => ({ amountKobo: p.amountKobo, method: p.method, status: p.status, paidAt: p.paidAt })),
    consents: await latest(tx, 'guardian', guardianId),
  };
}

/** Parents: privacy notice, consent choices and data requests. */
@ForAudience('parent')
@Controller('parent/privacy')
export class ParentPrivacyController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  status(@CurrentUser() u: ParentPrincipal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const answers = await latest(tx, 'guardian', u.guardianId);
      const needed = !answers.data_processing || answers.data_processing.version !== PRIVACY_NOTICE_VERSION;
      const requests = await tx.select().from(dataRequests).where(eq(dataRequests.guardianId, u.guardianId)).orderBy(desc(dataRequests.createdAt));
      return { version: PRIVACY_NOTICE_VERSION, purposes: CONSENT_PURPOSES, answers, needed, requests };
    });
  }

  @Post('consent')
  consent(@CurrentUser() u: ParentPrincipal, @Body() body: unknown) {
    const input = parse(consentSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      await tx.insert(consents).values(
        purposes.map((p) => ({ schoolId: u.schoolId, subjectType: 'guardian', subjectId: u.guardianId, purpose: p, version: PRIVACY_NOTICE_VERSION, granted: input[p] })),
      );
      return { saved: true, answers: await latest(tx, 'guardian', u.guardianId) };
    });
  }

  @Post('requests')
  request(@CurrentUser() u: ParentPrincipal, @Body() body: unknown) {
    const input = parse(requestSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [open] = await tx
        .select()
        .from(dataRequests)
        .where(and(eq(dataRequests.guardianId, u.guardianId), eq(dataRequests.kind, input.kind), eq(dataRequests.status, 'open')));
      if (open) throw new BadRequestException('You already have an open request of this kind');
      const [row] = await tx.insert(dataRequests).values({ ...input, schoolId: u.schoolId, guardianId: u.guardianId }).returning();
      return row;
    });
  }

  /** A parent can download their own family's data at any time. */
  @Get('export')
  export(@CurrentUser() u: ParentPrincipal) {
    return this.dbs.withSchool(u.schoolId, (tx) => familyExport(tx, u.guardianId));
  }
}

/** The school's side: who has agreed to what, and data requests to answer. */
@Roles(...LEADERSHIP)
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly dbs: DbService) {}

  @Get('consents')
  summary(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const parents = await tx.select({ id: guardians.id, fullName: guardians.fullName, phone: guardians.phone }).from(guardians);
      const rows = await tx.select().from(consents).where(eq(consents.subjectType, 'guardian')).orderBy(desc(consents.createdAt));
      const latestBy = new Map<string, Map<string, boolean>>();
      for (const r of rows) {
        if (r.version !== PRIVACY_NOTICE_VERSION) continue;
        const m = latestBy.get(r.subjectId) ?? new Map<string, boolean>();
        if (!m.has(r.purpose)) m.set(r.purpose, r.granted);
        latestBy.set(r.subjectId, m);
      }
      const counts = Object.fromEntries(purposes.map((p) => [p, parents.filter((g) => latestBy.get(g.id)?.get(p)).length]));
      const applicants = (await tx.select({ id: consents.id }).from(consents).where(eq(consents.subjectType, 'applicant'))).length;
      return {
        version: PRIVACY_NOTICE_VERSION,
        purposes: CONSENT_PURPOSES,
        parents: parents.length,
        counts,
        applicants,
        waiting: parents.filter((g) => !latestBy.get(g.id)?.get('data_processing')).slice(0, 200),
      };
    });
  }

  @Get('requests')
  requests(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, (tx) =>
      tx
        .select({ request: dataRequests, parent: guardians.fullName, phone: guardians.phone })
        .from(dataRequests)
        .innerJoin(guardians, eq(guardians.id, dataRequests.guardianId))
        .orderBy(desc(dataRequests.createdAt))
        .then((rows) => rows.map((r) => ({ ...r.request, parent: r.parent, phone: r.phone }))),
    );
  }

  @Get('requests/:id/export')
  exportFor(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [r] = await tx.select().from(dataRequests).where(eq(dataRequests.id, parse(uuidParam, id)));
      found(r, 'Request');
      return familyExport(tx, r.guardianId);
    });
  }

  @Patch('requests/:id')
  resolve(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(resolveSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [row] = await tx
        .update(dataRequests)
        .set({ ...input, resolvedAt: new Date() })
        .where(and(eq(dataRequests.id, parse(uuidParam, id)), eq(dataRequests.status, 'open')))
        .returning();
      if (!row) throw new BadRequestException('This request has already been answered');
      return row;
    });
  }
}

/** The school's privacy notice, public on its website. */
@Public()
@Controller('public/schools/:slug/privacy')
export class PublicPrivacyController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  async notice(@Param('slug') slug: string) {
    const [s] = await this.dbs.db.select().from(schools).where(eq(schools.slug, parse(slugParam, slug)));
    if (!s) throw new NotFoundException('School not found');
    return { school: { name: s.name, address: s.address, email: s.email, phone: s.phone, slug: s.slug }, version: PRIVACY_NOTICE_VERSION, purposes: CONSENT_PURPOSES };
  }
}
