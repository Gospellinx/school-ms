import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { earnedBadges, levelFor, POINTS, pointStats, BADGES } from '@school-ms/core';
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Principal, StudentPrincipal } from '../auth/auth.types';
import { CurrentUser, ForAudience } from '../auth/decorators';
import { assertTeachesSubject } from '../common/access';
import { found, parse, uuidParam } from '../common/validation';
import { Tx } from '../db/client';
import { DbService } from '../db/db.service';
import { cbtAttempts, classes, classSubjects, lessons, staff, studentPoints, students, subjects } from '../db/schema';
import { PlanService } from '../billing/plan.service';

const lessonSchema = z
  .object({
    subjectId: z.string().uuid(),
    classId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(2).max(140),
    kind: z.enum(['video', 'audio', 'note']),
    url: z.string().trim().url().max(500).nullable().optional(),
    body: z.string().trim().max(20_000).nullable().optional(),
    minutes: z.number().int().min(1).max(300).nullable().optional(),
    published: z.boolean().default(true),
  })
  .refine((l) => l.kind === 'note' ? Boolean(l.body) : Boolean(l.url), { message: 'Videos and audio need a link; notes need some text', path: ['url'] });

/** A link to YouTube becomes an embeddable player address; other links are opened as they are. */
export function embedUrl(url: string | null): string | null {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  return null;
}

/** Every point a student has: finished lessons, plus submitted CBT tests and practice from cbt_attempts. */
async function pointRows(tx: Tx, studentIds: string[]) {
  if (!studentIds.length) return [];
  const lessonRows = await tx
    .select({ studentId: studentPoints.studentId, source: studentPoints.source, points: studentPoints.points, at: studentPoints.createdAt })
    .from(studentPoints)
    .where(inArray(studentPoints.studentId, studentIds));
  const attempts = await tx
    .select({ studentId: cbtAttempts.studentId, kind: cbtAttempts.kind, at: cbtAttempts.submittedAt })
    .from(cbtAttempts)
    .where(and(inArray(cbtAttempts.studentId, studentIds), isNotNull(cbtAttempts.submittedAt)));
  const day = (d: Date) => new Date(d.getTime() + 3600_000).toISOString().slice(0, 10);
  return [
    ...lessonRows.map((r) => ({ studentId: r.studentId, source: r.source, points: r.points, day: day(r.at) })),
    ...attempts.map((a) => ({ studentId: a.studentId, source: a.kind === 'test' ? 'cbt' : 'prep', points: a.kind === 'test' ? POINTS.cbt : POINTS.prep, day: day(a.at!) })),
  ];
}

const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

/** Teachers add video, audio and written lessons for their subjects. */
@Controller('lessons')
export class LessonsController {
  constructor(
    private readonly dbs: DbService,
    private readonly plans: PlanService,
  ) {}

  @Get()
  list(@CurrentUser() u: Principal, @Query('subjectId') subjectId?: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const rows = await tx
        .select({ lesson: lessons, subject: subjects.name, className: classes.name, arm: classes.arm, author: staff.fullName })
        .from(lessons)
        .innerJoin(subjects, eq(subjects.id, lessons.subjectId))
        .leftJoin(classes, eq(classes.id, lessons.classId))
        .leftJoin(staff, eq(staff.id, lessons.createdBy))
        .where(subjectId ? eq(lessons.subjectId, parse(uuidParam, subjectId)) : undefined)
        .orderBy(desc(lessons.createdAt))
        .limit(300);
      const views = await tx.execute(sql`select ref_id, count(*)::int as n from student_points where source = 'lesson' group by ref_id`);
      const seen = new Map(views.rows.map((v) => [String(v.ref_id), Number(v.n)]));
      return rows.map((r) => ({ ...r.lesson, subject: r.subject, className: r.className ? `${r.className}${r.arm ? ` ${r.arm}` : ''}` : null, author: r.author, embedUrl: embedUrl(r.lesson.url), completions: seen.get(r.lesson.id) ?? 0 }));
    });
  }

  @Post()
  async create(@CurrentUser() u: Principal, @Body() body: unknown) {
    const input = parse(lessonSchema, body);
    await this.plans.assertModule(u.schoolId, 'learning');
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      if (u.role === 'teacher') {
        const links = await tx.select().from(classSubjects).where(and(eq(classSubjects.subjectId, input.subjectId), eq(classSubjects.teacherId, u.staffId)));
        if (!links.length) throw new BadRequestException('You do not teach this subject');
        if (input.classId) await assertTeachesSubject(tx, u, input.classId, input.subjectId);
      }
      const [row] = await tx.insert(lessons).values({ ...input, schoolId: u.schoolId, createdBy: u.staffId }).returning();
      return row;
    });
  }

  @Patch(':id')
  edit(@CurrentUser() u: Principal, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(z.object({ title: z.string().trim().min(2).max(140).optional(), published: z.boolean().optional(), body: z.string().max(20_000).nullable().optional() }), body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [row] = await tx.select().from(lessons).where(eq(lessons.id, parse(uuidParam, id)));
      found(row, 'Lesson');
      if (u.role === 'teacher' && row.createdBy !== u.staffId) throw new BadRequestException('Only the teacher who added this lesson can change it');
      const [out] = await tx.update(lessons).set(input).where(eq(lessons.id, row.id)).returning();
      return out;
    });
  }

  @Delete(':id')
  remove(@CurrentUser() u: Principal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [row] = await tx.select().from(lessons).where(eq(lessons.id, parse(uuidParam, id)));
      found(row, 'Lesson');
      if (u.role === 'teacher' && row.createdBy !== u.staffId) throw new BadRequestException('Only the teacher who added this lesson can delete it');
      await tx.delete(lessons).where(eq(lessons.id, row.id));
      return { deleted: true };
    });
  }

  /** Points and badges for every student in a class, best first. */
  @Get('leaderboard/:classId')
  leaderboard(@CurrentUser() u: Principal, @Param('classId') classId: string) {
    return this.dbs.withSchool(u.schoolId, (tx) => classBoard(tx, parse(uuidParam, classId), null));
  }
}

async function classBoard(tx: Tx, classId: string, me: string | null) {
  const roster = await tx.select({ id: students.id, firstName: students.firstName, lastName: students.lastName }).from(students).where(eq(students.classId, classId));
  const rows = await pointRows(tx, roster.map((r) => r.id));
  const t = today();
  return roster
    .map((s) => {
      const stats = pointStats(rows.filter((r) => r.studentId === s.id), t);
      return {
        studentId: s.id,
        // Classmates see first name and initial only.
        name: me === null || s.id === me ? `${s.firstName} ${s.lastName}` : `${s.firstName} ${s.lastName.slice(0, 1)}.`,
        points: stats.total,
        level: levelFor(stats.total).level,
        badges: earnedBadges(stats).length,
        streak: stats.currentStreak,
        isMe: s.id === me,
      };
    })
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** A student's lessons, points, badges and class leaderboard. */
@ForAudience('student')
@Controller('student/learning')
export class StudentLearningController {
  constructor(private readonly dbs: DbService) {}

  @Get('lessons')
  lessons(@CurrentUser() u: StudentPrincipal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [me] = await tx.select().from(students).where(eq(students.id, u.studentId));
      if (!me?.classId) return [];
      const mySubjects = (await tx.select({ id: classSubjects.subjectId }).from(classSubjects).where(eq(classSubjects.classId, me.classId))).map((s) => s.id);
      if (!mySubjects.length) return [];
      const rows = await tx
        .select({ lesson: lessons, subject: subjects.name })
        .from(lessons)
        .innerJoin(subjects, eq(subjects.id, lessons.subjectId))
        .where(and(eq(lessons.published, true), inArray(lessons.subjectId, mySubjects), or(isNull(lessons.classId), eq(lessons.classId, me.classId))))
        .orderBy(desc(lessons.createdAt))
        .limit(200);
      const done = new Set(
        (await tx.select({ ref: studentPoints.refId }).from(studentPoints).where(and(eq(studentPoints.studentId, u.studentId), eq(studentPoints.source, 'lesson')))).map((d) => d.ref),
      );
      return rows.map((r) => ({ ...r.lesson, subject: r.subject, embedUrl: embedUrl(r.lesson.url), done: done.has(r.lesson.id) }));
    });
  }

  /** Marks a lesson finished and awards its points once. */
  @Post('lessons/:id/done')
  done(@CurrentUser() u: StudentPrincipal, @Param('id') id: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [lesson] = await tx.select().from(lessons).where(and(eq(lessons.id, parse(uuidParam, id)), eq(lessons.published, true)));
      if (!lesson) throw new NotFoundException('Lesson not found');
      const [row] = await tx
        .insert(studentPoints)
        .values({ schoolId: u.schoolId, studentId: u.studentId, source: 'lesson', refId: lesson.id, points: POINTS.lesson })
        .onConflictDoNothing()
        .returning();
      return { awarded: row ? POINTS.lesson : 0 };
    });
  }

  @Get('progress')
  progress(@CurrentUser() u: StudentPrincipal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [me] = await tx.select().from(students).where(eq(students.id, u.studentId));
      const stats = pointStats(await pointRows(tx, [u.studentId]), today());
      const earned = new Set(earnedBadges(stats).map((b) => b.key));
      const board = me?.classId ? await classBoard(tx, me.classId, u.studentId) : [];
      return {
        stats,
        level: levelFor(stats.total),
        badges: BADGES.map(({ key, name, description }) => ({ key, name, description, earned: earned.has(key) })),
        leaderboard: board.slice(0, 10),
        myRank: board.find((b) => b.isMe)?.rank ?? null,
        classSize: board.length,
        pointsFor: POINTS,
      };
    });
  }
}
