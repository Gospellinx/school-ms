import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { and, asc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Principal } from '../auth/auth.types';
import { CurrentUser, ForAudience } from '../auth/decorators';
import { parse, uuidParam } from '../common/validation';
import { DbService } from '../db/db.service';
import { BANK_STARTER } from '../db/bank-starter';
import { bankQuestions, questions, subjects } from '../db/schema';

const exams = ['school', 'bece', 'waec', 'neco', 'jamb'] as const;
const kinds = ['nursery', 'primary', 'junior_secondary', 'senior_secondary'] as const;

const bankQuestionSchema = z
  .object({
    subject: z.string().trim().min(2).max(60),
    exam: z.enum(exams),
    sectionKind: z.enum(kinds).nullable().optional(),
    topic: z.string().trim().min(2).max(120),
    body: z.string().trim().min(5).max(2000),
    options: z.array(z.object({ key: z.string().min(1).max(2), text: z.string().min(1).max(500) })).min(2).max(6),
    answer: z.string().min(1).max(2),
    explanation: z.string().max(2000).nullable().optional(),
    year: z.number().int().min(1980).max(2100).nullable().optional(),
  })
  .refine((q) => q.options.some((o) => o.key === q.answer), { message: 'The answer must be one of the options', path: ['answer'] });

const filterSchema = z.object({
  subject: z.string().max(60).optional(),
  exam: z.enum(exams).optional(),
  q: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
const importSchema = z.object({ subjectId: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(200) });

function where(f: z.infer<typeof filterSchema>) {
  const parts = [];
  if (f.subject) parts.push(eq(bankQuestions.subject, f.subject));
  if (f.exam) parts.push(eq(bankQuestions.exam, f.exam));
  if (f.q) parts.push(ilike(bankQuestions.body, `%${f.q}%`));
  return parts.length ? and(...parts) : undefined;
}

/** Topics and counts per subject, for the bank's filter chips. */
async function summary(db: DbService['db']) {
  const r = await db.execute(sql`select subject, exam::text as exam, count(*)::int as n from bank_questions group by subject, exam order by subject, exam`);
  return r.rows.map((x) => ({ subject: String(x.subject), exam: String(x.exam), count: Number(x.n) }));
}

/** LearnPeak's shared past-question style bank, managed by the super admin. */
@ForAudience('platform')
@Controller('platform/bank-questions')
export class PlatformQuestionBankController {
  constructor(private readonly dbs: DbService) {}

  @Get('summary')
  summary() {
    return summary(this.dbs.db);
  }

  @Get()
  list(@Query() q: unknown) {
    const f = parse(filterSchema, q);
    return this.dbs.db.select().from(bankQuestions).where(where(f)).orderBy(asc(bankQuestions.subject), asc(bankQuestions.topic)).limit(f.limit);
  }

  @Post()
  async add(@Body() body: unknown) {
    const input = parse(z.union([bankQuestionSchema, z.object({ questions: z.array(bankQuestionSchema).min(1).max(500) })]), body);
    const rows = 'questions' in input ? input.questions : [input];
    const saved = await this.dbs.db.insert(bankQuestions).values(rows).returning({ id: bankQuestions.id });
    return { added: saved.length };
  }

  /** Adds LearnPeak's starter questions (original, exam-style) that are not in the bank yet. */
  @Post('starter')
  async starter() {
    return { added: await loadStarterQuestions(this.dbs.db) };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    const [row] = await this.dbs.db.delete(bankQuestions).where(eq(bankQuestions.id, parse(uuidParam, id))).returning({ id: bankQuestions.id });
    if (!row) throw new NotFoundException('Question not found');
    return { deleted: true };
  }
}

/** Teachers browse the shared bank and copy questions into their school's own bank (for CBT and exam prep). */
@Controller('question-bank')
export class QuestionBankController {
  constructor(private readonly dbs: DbService) {}

  @Get('summary')
  summary() {
    return summary(this.dbs.db);
  }

  @Get()
  list(@Query() q: unknown) {
    const f = parse(filterSchema, q);
    return this.dbs.db.select().from(bankQuestions).where(where(f)).orderBy(asc(bankQuestions.topic)).limit(f.limit);
  }

  /** Copies questions into the school's bank under one of its subjects. Copies already taken are skipped. */
  @Post('import')
  async import(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(importSchema, body);
    const picked = await this.dbs.db.select().from(bankQuestions).where(inArray(bankQuestions.id, input.ids));
    if (!picked.length) throw new BadRequestException('Pick at least one question');
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [subject] = await tx.select().from(subjects).where(eq(subjects.id, input.subjectId));
      if (!subject) throw new NotFoundException('Subject not found');
      const existing = await tx
        .select({ source: questions.source })
        .from(questions)
        .where(inArray(questions.source, picked.map((p) => `bank:${p.id}`)));
      const taken = new Set(existing.map((e) => e.source));
      const fresh = picked.filter((p) => !taken.has(`bank:${p.id}`));
      if (fresh.length) {
        await tx.insert(questions).values(
          fresh.map((p) => ({
            schoolId: u.schoolId,
            subjectId: subject.id,
            topic: p.topic,
            body: p.body,
            options: p.options,
            answer: p.answer,
            explanation: p.explanation,
            exam: p.exam,
            year: p.year,
            sectionKind: p.sectionKind,
            source: `bank:${p.id}`,
            createdBy: u.staffId,
          })),
        );
      }
      return { imported: fresh.length, skipped: picked.length - fresh.length };
    });
  }
}

/** Inserts the starter questions whose wording is not in the bank yet. Returns how many were added. */
export async function loadStarterQuestions(db: DbService['db']): Promise<number> {
  const have = new Set((await db.select({ body: bankQuestions.body }).from(bankQuestions)).map((r) => r.body));
  const fresh = BANK_STARTER.filter((q) => !have.has(q.body));
  if (fresh.length) await db.insert(bankQuestions).values(fresh);
  return fresh.length;
}
