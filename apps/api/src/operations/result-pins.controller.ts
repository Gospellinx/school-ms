import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { cleanPin, scratchPin, scratchSerial } from '@school-ms/core';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Principal } from '../auth/auth.types';
import { CurrentUser, LEADERSHIP, Public, Roles } from '../auth/decorators';
import { found, parse, uuidParam } from '../common/validation';
import { DbService } from '../db/db.service';
import { academicSessions, resultPins, schools, students, terms } from '../db/schema';
import { PortalResultsService } from '../portal/portal-results.service';
import { PlanService } from '../billing/plan.service';

const createSchema = z.object({
  termId: z.string().uuid(),
  count: z.number().int().min(1).max(2000),
  usesPerPin: z.number().int().min(1).max(20).default(5),
});
const checkSchema = z.object({
  admissionNumber: z.string().trim().min(1).max(40),
  pin: z.string().trim().min(8).max(20),
});
const slugParam = z.string().regex(/^[a-z0-9-]{2,40}$/);

/** Result-checker scratch cards: the school prints and sells PINs; families check results with one. */
@Roles(...LEADERSHIP)
@Controller('result-pins')
export class ResultPinsController {
  constructor(
    private readonly dbs: DbService,
    private readonly plans: PlanService,
  ) {}

  /** Batches for a term, with how many cards are sold and used. */
  @Get()
  batches(@CurrentUser() u: Principal, @Query('termId') termId?: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const r = await tx.execute(sql`
        select batch, term_id, min(created_at) as created_at, count(*)::int as total,
               count(*) filter (where sold)::int as sold, count(*) filter (where student_id is not null)::int as used
        from result_pins ${termId ? sql`where term_id = ${parse(uuidParam, termId)}` : sql``}
        group by batch, term_id order by min(created_at) desc`);
      return r.rows.map((x) => ({ batch: String(x.batch), termId: String(x.term_id), createdAt: x.created_at, total: Number(x.total), sold: Number(x.sold), used: Number(x.used) }));
    });
  }

  @Get('batches/:batch')
  cards(@CurrentUser() u: Principal, @Param('batch') batch: string) {
    return this.dbs.withSchool(u.schoolId, (tx) =>
      tx
        .select({
          id: resultPins.id,
          serial: resultPins.serial,
          pin: resultPins.pin,
          usesLeft: resultPins.usesLeft,
          sold: resultPins.sold,
          firstUsedAt: resultPins.firstUsedAt,
          student: sql<string | null>`(select s.last_name || ' ' || s.first_name || ' (' || s.admission_number || ')' from students s where s.id = ${resultPins.studentId})`,
        })
        .from(resultPins)
        .where(eq(resultPins.batch, batch.slice(0, 60)))
        .orderBy(asc(resultPins.serial)),
    );
  }

  /** Makes a batch of cards for one term. The PINs are shown so the school can print them. */
  @Post()
  async create(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(createSchema, body);
    await this.plans.assertModule(u.schoolId, 'operations');
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [term] = await tx
        .select({ id: terms.id, number: terms.number, session: academicSessions.name })
        .from(terms)
        .innerJoin(academicSessions, eq(academicSessions.id, terms.sessionId))
        .where(eq(terms.id, input.termId));
      found(term, 'Term');
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(resultPins).where(eq(resultPins.termId, term.id));
      const batch = `${term.session} T${term.number} #${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
      const used = new Set((await tx.select({ pin: resultPins.pin }).from(resultPins)).map((r) => r.pin));
      const rows = [];
      for (let i = 0; i < input.count; i++) {
        let pin = scratchPin();
        while (used.has(pin)) pin = scratchPin();
        used.add(pin);
        rows.push({ schoolId: u.schoolId, termId: term.id, batch, serial: scratchSerial(term.session, term.number, n + i + 1), pin, usesLeft: input.usesPerPin });
      }
      for (let i = 0; i < rows.length; i += 500) await tx.insert(resultPins).values(rows.slice(i, i + 500));
      return { batch, created: rows.length };
    });
  }

  @Patch(':id')
  async mark(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const { sold } = parse(z.object({ sold: z.boolean() }), body);
    const [row] = await this.dbs.withSchool(u.schoolId, (tx) =>
      tx.update(resultPins).set({ sold }).where(eq(resultPins.id, parse(uuidParam, id))).returning({ id: resultPins.id, sold: resultPins.sold }),
    );
    return found(row, 'Card');
  }

  /** Marks every card in a batch as sold (handed to the bursar or a vendor). */
  @Post('batches/:batch/sold')
  async sellBatch(@CurrentUser() u: Principal, @Param('batch') batch: string) {
    const rows = await this.dbs.withSchool(u.schoolId, (tx) => tx.update(resultPins).set({ sold: true }).where(eq(resultPins.batch, batch.slice(0, 60))).returning({ id: resultPins.id }));
    return { sold: rows.length };
  }
}

/** The public result checker on the school's website: admission number + scratch-card PIN. */
@Public()
@Controller('public/schools/:slug/result-check')
export class PublicResultCheckController {
  constructor(
    private readonly dbs: DbService,
    private readonly portal: PortalResultsService,
  ) {}

  @Post()
  async check(@Param('slug') slug: string, @Body() body: unknown) {
    const input = parse(checkSchema, body);
    const [school] = await this.dbs.db.select().from(schools).where(eq(schools.slug, parse(slugParam, slug)));
    if (!school) throw new NotFoundException('School not found');
    const pin = cleanPin(input.pin);
    const { card, studentId } = await this.dbs.withSchool(school.id, async (tx) => {
      const [card] = await tx.select().from(resultPins).where(eq(resultPins.pin, pin));
      if (!card) throw new BadRequestException('That PIN is not valid. Check the card and try again.');
      const [student] = await tx
        .select({ id: students.id })
        .from(students)
        .where(sql`upper(${students.admissionNumber}) = ${input.admissionNumber.toUpperCase()}`);
      if (!student) throw new BadRequestException('We could not find that admission number.');
      if (card.studentId && card.studentId !== student.id) throw new ForbiddenException('This card has already been used by another student.');
      if (card.usesLeft <= 0) throw new ForbiddenException('This card has been used up. Buy a new card from the school.');
      return { card, studentId: student.id };
    });
    // Unreleased results or unpaid fees stop here, before a use is taken off the card.
    const report = await this.portal.reportCard(school.id, studentId, card.termId);
    const [left] = await this.dbs.withSchool(school.id, (tx) =>
      tx
        .update(resultPins)
        .set({ studentId, usesLeft: sql`${resultPins.usesLeft} - 1`, firstUsedAt: card.firstUsedAt ?? new Date(), sold: true })
        .where(and(eq(resultPins.id, card.id), sql`${resultPins.usesLeft} > 0`))
        .returning({ usesLeft: resultPins.usesLeft }),
    );
    if (!left) throw new ForbiddenException('This card has been used up. Buy a new card from the school.');
    return { usesLeft: left?.usesLeft ?? 0, report };
  }
}
