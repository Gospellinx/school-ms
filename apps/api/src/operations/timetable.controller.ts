import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Put } from '@nestjs/common';
import { isClockTime, teacherClashes, WEEKDAYS } from '@school-ms/core';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { ParentPrincipal, Principal, StudentPrincipal } from '../auth/auth.types';
import { CurrentUser, ForAudience, LEADERSHIP, Roles } from '../auth/decorators';
import { parse, uuidParam } from '../common/validation';
import { Tx } from '../db/client';
import { DbService } from '../db/db.service';
import { classes, classSubjects, staff, studentGuardians, students, subjects, timetablePeriods, timetableSlots } from '../db/schema';

const periodsSchema = z.object({
  periods: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40),
        startsAt: z.string().refine(isClockTime, 'Use HH:MM'),
        endsAt: z.string().refine(isClockTime, 'Use HH:MM'),
        isBreak: z.boolean().default(false),
      }),
    )
    .max(16),
});
const slotsSchema = z.object({
  slots: z.array(z.object({ day: z.number().int().min(1).max(5), periodId: z.string().uuid(), subjectId: z.string().uuid() })).max(16 * 5),
});

/** A class's week: periods down the side, Monday to Friday across. */
async function classWeek(tx: Tx, classId: string) {
  const periods = await tx.select().from(timetablePeriods).orderBy(asc(timetablePeriods.sortOrder));
  const slots = await tx
    .select({ id: timetableSlots.id, day: timetableSlots.day, periodId: timetableSlots.periodId, subjectId: timetableSlots.subjectId, subject: subjects.name, teacher: staff.fullName })
    .from(timetableSlots)
    .innerJoin(subjects, eq(subjects.id, timetableSlots.subjectId))
    .leftJoin(staff, eq(staff.id, timetableSlots.teacherId))
    .where(eq(timetableSlots.classId, classId));
  return { days: WEEKDAYS, periods, slots };
}

/** School bell times and each class's weekly timetable. */
@Controller('timetable')
export class TimetableController {
  constructor(private readonly dbs: DbService) {}

  @Get('periods')
  periods(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, (tx) => tx.select().from(timetablePeriods).orderBy(asc(timetablePeriods.sortOrder)));
  }

  /** Replaces the bell schedule. Periods keep their ids by position, so existing timetables survive edits to times. */
  @Roles(...LEADERSHIP)
  @Put('periods')
  setPeriods(@CurrentUser() u: Principal, @Body() body: unknown) {
    const { periods } = parse(periodsSchema, body);
    for (const p of periods) if (p.endsAt <= p.startsAt) throw new BadRequestException(`${p.label} must end after it starts`);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const existing = await tx.select().from(timetablePeriods).orderBy(asc(timetablePeriods.sortOrder));
      for (const [i, p] of periods.entries()) {
        const row = existing[i];
        if (row) await tx.update(timetablePeriods).set({ ...p, sortOrder: i }).where(eq(timetablePeriods.id, row.id));
        else await tx.insert(timetablePeriods).values({ ...p, sortOrder: i, schoolId: u.schoolId });
      }
      const extra = existing.slice(periods.length).map((p) => p.id);
      if (extra.length) await tx.delete(timetablePeriods).where(inArray(timetablePeriods.id, extra));
      return tx.select().from(timetablePeriods).orderBy(asc(timetablePeriods.sortOrder));
    });
  }

  @Get('classes/:classId')
  forClass(@CurrentUser() u: Principal, @Param('classId') classId: string) {
    return this.dbs.withSchool(u.schoolId, (tx) => classWeek(tx, parse(uuidParam, classId)));
  }

  /**
   * Saves a class's whole week. Each subject's teacher comes from Classes & Subjects, and the save
   * is refused if that teacher is already teaching another class in the same period.
   */
  @Roles(...LEADERSHIP)
  @Put('classes/:classId')
  save(@CurrentUser() u: Principal, @Param('classId') classIdRaw: string, @Body() body: unknown) {
    const classId = parse(uuidParam, classIdRaw);
    const { slots } = parse(slotsSchema, body);
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [cls] = await tx.select().from(classes).where(eq(classes.id, classId));
      if (!cls) throw new NotFoundException('Class not found');
      const periods = await tx.select().from(timetablePeriods);
      const links = await tx.select().from(classSubjects).where(eq(classSubjects.classId, classId));
      const rows = slots.map((s) => {
        const period = periods.find((p) => p.id === s.periodId);
        if (!period) throw new BadRequestException('Unknown period');
        if (period.isBreak) throw new BadRequestException(`${period.label} is a break`);
        const link = links.find((l) => l.subjectId === s.subjectId);
        if (!link) throw new BadRequestException('That subject is not taken by this class. Add it under Classes & Subjects first.');
        return { schoolId: u.schoolId, classId, day: s.day, periodId: s.periodId, subjectId: s.subjectId, teacherId: link.teacherId };
      });
      const others = await tx.select().from(timetableSlots).where(ne(timetableSlots.classId, classId));
      const clashes = teacherClashes([...others, ...rows]).filter(([a, b]) => a.classId === classId || b.classId === classId);
      if (clashes.length) {
        const names = new Map((await tx.select().from(staff)).map((s) => [s.id, s.fullName]));
        const allClasses = new Map((await tx.select().from(classes)).map((c) => [c.id, `${c.name}${c.arm ? ` ${c.arm}` : ''}`]));
        const [a, b] = clashes[0];
        const other = a.classId === classId ? b : a;
        const period = periods.find((p) => p.id === a.periodId);
        throw new BadRequestException(
          `${names.get(a.teacherId!) ?? 'A teacher'} already teaches ${allClasses.get(other.classId)} on ${WEEKDAYS[a.day - 1]} in ${period?.label ?? 'that period'}.`,
        );
      }
      await tx.delete(timetableSlots).where(eq(timetableSlots.classId, classId));
      if (rows.length) await tx.insert(timetableSlots).values(rows);
      return classWeek(tx, classId);
    });
  }

  /** The signed-in teacher's week across all their classes. */
  @Get('mine')
  mine(@CurrentUser() u: Principal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const periods = await tx.select().from(timetablePeriods).orderBy(asc(timetablePeriods.sortOrder));
      const slots = await tx
        .select({ id: timetableSlots.id, day: timetableSlots.day, periodId: timetableSlots.periodId, subject: subjects.name, className: classes.name, arm: classes.arm })
        .from(timetableSlots)
        .innerJoin(subjects, eq(subjects.id, timetableSlots.subjectId))
        .innerJoin(classes, eq(classes.id, timetableSlots.classId))
        .where(eq(timetableSlots.teacherId, u.staffId));
      return { days: WEEKDAYS, periods, slots };
    });
  }
}

@ForAudience('student')
@Controller('student/timetable')
export class StudentTimetableController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  week(@CurrentUser() u: StudentPrincipal) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const [me] = await tx.select({ classId: students.classId }).from(students).where(eq(students.id, u.studentId));
      if (!me?.classId) return { days: WEEKDAYS, periods: [], slots: [] };
      return classWeek(tx, me.classId);
    });
  }
}

@ForAudience('parent')
@Controller('parent/children/:studentId/timetable')
export class ParentTimetableController {
  constructor(private readonly dbs: DbService) {}

  @Get()
  week(@CurrentUser() u: ParentPrincipal, @Param('studentId') studentId: string) {
    return this.dbs.withSchool(u.schoolId, async (tx) => {
      const id = parse(uuidParam, studentId);
      const [link] = await tx.select().from(studentGuardians).where(and(eq(studentGuardians.guardianId, u.guardianId), eq(studentGuardians.studentId, id)));
      if (!link) throw new NotFoundException('Student not found');
      const [child] = await tx.select({ classId: students.classId }).from(students).where(eq(students.id, id));
      if (!child?.classId) return { days: WEEKDAYS, periods: [], slots: [] };
      return classWeek(tx, child.classId);
    });
  }
}
