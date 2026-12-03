import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { and, asc, count, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { accessKey } from '../admissions/admissions.service';
import { Principal } from '../auth/auth.types';
import { CurrentUser, LEADERSHIP, Public, Roles } from '../auth/decorators';
import { todayInLagos } from '../common/access';
import { found, parse, uuidParam } from '../common/validation';
import { DbService } from '../db/db.service';
import { jobApplications, jobOpenings, schools, staff, staffClock } from '../db/schema';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const openingSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(5000),
  employmentType: z.string().trim().max(40).default('Full time'),
  closesOn: isoDate.nullable().optional(),
  status: z.enum(['open', 'closed']).default('open'),
});
const applySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(20),
  coverNote: z.string().trim().max(3000).optional(),
  website: z.string().max(0).optional(),
});
const statusSchema = z.object({ status: z.enum(['new', 'shortlisted', 'interview', 'hired', 'rejected']) });
const slugParam = z.string().regex(/^[a-z0-9-]{2,40}$/);
const CV_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'];
const CV_MAX = 3 * 1024 * 1024;

const jobKey = (id: string) => accessKey(`job-${id}`);
function keyOk(id: string, key?: string) {
  if (!key) return false;
  const a = Buffer.from(jobKey(id));
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Staff recruitment: openings, the careers page on the school website, and applications. */
@Roles(...LEADERSHIP)
@Controller('recruitment')
export class RecruitmentController {
  constructor(private readonly dbs: DbService) {}

  @Get('openings')
  openings(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const rows = await tx.select().from(jobOpenings).orderBy(desc(jobOpenings.createdAt));
      const counts = await tx.select({ openingId: jobApplications.openingId, n: count() }).from(jobApplications).groupBy(jobApplications.openingId);
      return rows.map((r) => ({ ...r, applications: counts.find((c) => c.openingId === r.id)?.n ?? 0 }));
    });
  }

  @Post('openings')
  async create(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(openingSchema, body);
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) => tx.insert(jobOpenings).values({ ...input, schoolId: u.schoolId }).returning());
    return row;
  }

  @Patch('openings/:id')
  async edit(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(openingSchema.partial(), body);
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx.update(jobOpenings).set(input).where(eq(jobOpenings.id, parse(uuidParam, id))).returning(),
    );
    return found(row, 'Opening');
  }

  @Get('openings/:id/applications')
  applications(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, (tx) =>
      tx
        .select({
          id: jobApplications.id,
          fullName: jobApplications.fullName,
          email: jobApplications.email,
          phone: jobApplications.phone,
          coverNote: jobApplications.coverNote,
          cvFileName: jobApplications.cvFileName,
          status: jobApplications.status,
          createdAt: jobApplications.createdAt,
        })
        .from(jobApplications)
        .where(eq(jobApplications.openingId, parse(uuidParam, id)))
        .orderBy(desc(jobApplications.createdAt)),
    );
  }

  @Patch('applications/:id')
  async setStatus(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const { status } = parse(statusSchema, body);
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx.update(jobApplications).set({ status }).where(eq(jobApplications.id, parse(uuidParam, id))).returning({ id: jobApplications.id, status: jobApplications.status }),
    );
    return found(row, 'Application');
  }

  @Get('applications/:id/cv')
  async cv(@CurrentUser() u: Principal, @Param('id') id: string, @Res() res: Response) {
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) => tx.select().from(jobApplications).where(eq(jobApplications.id, parse(uuidParam, id))));
    if (!row?.cvData) throw new NotFoundException('No CV uploaded');
    res.setHeader('content-type', row.cvMimeType ?? 'application/octet-stream');
    res.setHeader('content-disposition', `attachment; filename="${(row.cvFileName ?? 'cv').replace(/[^\w.-]/g, '_')}"`);
    res.send(row.cvData);
  }
}

/** The careers page on the school website. No login. */
@Public()
@Controller('public/schools/:slug/jobs')
export class PublicJobsController {
  constructor(private readonly dbs: DbService) {}

  private async school(slug: string) {
    const [s] = await this.dbs.db.select().from(schools).where(eq(schools.slug, parse(slugParam, slug)));
    if (!s) throw new NotFoundException('School not found');
    return s;
  }

  @Get()
  async open(@Param('slug') slug: string) {
    const school = await this.school(slug);
    const today = todayInLagos();
    const rows = await this.dbs.withSchool(school.id, (tx) =>
      tx
        .select({ id: jobOpenings.id, title: jobOpenings.title, description: jobOpenings.description, employmentType: jobOpenings.employmentType, closesOn: jobOpenings.closesOn })
        .from(jobOpenings)
        .where(and(eq(jobOpenings.status, 'open'), sql`(${jobOpenings.closesOn} is null or ${jobOpenings.closesOn} >= ${today})`))
        .orderBy(asc(jobOpenings.title)),
    );
    return { school: { name: school.name, slug: school.slug }, openings: rows };
  }

  /** Step 1: the form. Returns a key for step 2, the optional CV upload. */
  @Post(':id/apply')
  async apply(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown) {
    const school = await this.school(slug);
    const { website: _trap, ...input } = parse(applySchema, body);
    const today = todayInLagos();
    const row = await this.dbs.withSchool(school.id, async (tx) => {
      const [opening] = await tx.select().from(jobOpenings).where(eq(jobOpenings.id, parse(uuidParam, id)));
      if (!opening || opening.status !== 'open' || (opening.closesOn && opening.closesOn < today)) throw new BadRequestException('This job is no longer open');
      const [a] = await tx.insert(jobApplications).values({ ...input, email: input.email.toLowerCase(), schoolId: school.id, openingId: opening.id }).returning({ id: jobApplications.id });
      return a;
    });
    return { id: row.id, key: jobKey(row.id) };
  }

  /** Step 2: the CV itself as the request body (PDF, Word or a photo, up to 3 MB). */
  @Put('applications/:appId/cv')
  async uploadCv(
    @Param('slug') slug: string,
    @Param('appId') appId: string,
    @Query('key') key: string | undefined,
    @Query('fileName') fileName: string | undefined,
    @Query('mimeType') mimeType: string | undefined,
    @Req() req: { body: unknown },
  ) {
    const school = await this.school(slug);
    const id = parse(uuidParam, appId);
    if (!keyOk(id, key)) throw new ForbiddenException('This upload link is not valid');
    const data = req.body;
    if (!Buffer.isBuffer(data) || data.length === 0) throw new BadRequestException('Send the file as the request body');
    if (data.length > CV_MAX) throw new BadRequestException('The CV must be 3 MB or smaller');
    if (!mimeType || !CV_TYPES.includes(mimeType)) throw new BadRequestException('Upload a PDF, Word document or photo');
    await this.dbs.withSchool(school.id, (tx) =>
      tx
        .update(jobApplications)
        .set({ cvData: data, cvMimeType: mimeType, cvFileName: (fileName ?? 'cv').slice(0, 120) })
        .where(eq(jobApplications.id, id)),
    );
    return { uploaded: true };
  }
}

/** Staff sign in when they arrive and sign out when they leave. */
@Controller('clock')
export class StaffClockController {
  constructor(private readonly dbs: DbService) {}

  @Get('today')
  today(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [row] = await tx.select().from(staffClock).where(and(eq(staffClock.staffId, u.staffId), eq(staffClock.date, todayInLagos())));
      return { entry: row ?? null };
    });
  }

  @Post('in')
  clockIn(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [row] = await tx
        .insert(staffClock)
        .values({ schoolId: u.schoolId, staffId: u.staffId, date: todayInLagos(), clockIn: new Date() })
        .onConflictDoNothing()
        .returning();
      if (row) return row;
      const [existing] = await tx.select().from(staffClock).where(and(eq(staffClock.staffId, u.staffId), eq(staffClock.date, todayInLagos())));
      return existing;
    });
  }

  @Post('out')
  clockOut(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [row] = await tx
        .update(staffClock)
        .set({ clockOut: new Date() })
        .where(and(eq(staffClock.staffId, u.staffId), eq(staffClock.date, todayInLagos())))
        .returning();
      if (!row) throw new BadRequestException('Sign in for the day first');
      return row;
    });
  }

  /** Who came in on a day and when; leadership only. */
  @Roles(...LEADERSHIP)
  @Get('report')
  report(@CurrentUser() u: Principal, @Query('from') from?: string, @Query('to') to?: string) {
    const f = parse(isoDate, from ?? todayInLagos());
    const t = parse(isoDate, to ?? f);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const people = await tx.select({ id: staff.id, fullName: staff.fullName, role: staff.role }).from(staff).orderBy(asc(staff.fullName));
      const rows = await tx.select().from(staffClock).where(and(gte(staffClock.date, f), lte(staffClock.date, t)));
      return { from: f, to: t, staff: people, entries: rows };
    });
  }
}
