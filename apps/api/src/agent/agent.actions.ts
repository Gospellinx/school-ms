import { BadRequestException, ForbiddenException, GoneException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { AssessmentComponent, formatNaira, matchReadRows, nameSimilarity, normalizeNigerianPhone, ReadRow } from '@school-ms/core';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { Principal } from '../auth/auth.types';
import { assertTeachesClass, assertTeachesSubject, todayInLagos } from '../common/access';
import { AttendanceService } from '../attendance/attendance.service';
import { Tx } from '../db/client';
import { assertStudentRoom } from '../billing/plan.service';
import { DbService } from '../db/db.service';
import { agentActions, classes, classSubjects, invoices, sections, staff, students, subjects, terms } from '../db/schema';
import { FeesService } from '../fees/fees.service';
import { GuardiansService } from '../guardians/guardians.service';
import { ResultsService } from '../results/results.service';
import type { ClassCatalog } from './agent.intents';
import type { Portal } from './agent.pages';

// ------------------------------------------------------------ What can be changed, by whom

export const ACTION_TYPES = ['enter_scores', 'mark_attendance', 'record_payment', 'add_students'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** Teachers change their own classes' scores and registers; leadership can also take payments and add students. */
export const ACTIONS_FOR: Record<Portal, ActionType[]> = {
  admin: ['enter_scores', 'mark_attendance', 'record_payment', 'add_students'],
  teacher: ['enter_scores', 'mark_attendance'],
  parent: [],
  student: [],
  'super-admin': [],
};

const LEADERSHIP_ONLY: ActionType[] = ['record_payment', 'add_students'];

/** A proposal can be confirmed for this long; after that it has to be asked for again. */
const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;
/** Lines shown on the confirm card before "and N more". */
const PREVIEW_LINES = 8;

const attendanceStatus = z.enum(['present', 'absent', 'late', 'excused']);

/** A change as the AI (or practice mode) describes it: in names, as people say them. */
export const draftZod = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('enter_scores'),
    className: z.string(),
    subjectName: z.string(),
    rows: z
      .array(z.object({ student: z.string(), admissionNumber: z.string().default(''), scores: z.array(z.object({ column: z.string(), value: z.number() })) }))
      .max(500),
  }),
  z.object({
    type: z.literal('mark_attendance'),
    className: z.string(),
    date: z.string().default(''),
    notifyParents: z.boolean().default(true),
    rows: z.array(z.object({ student: z.string(), status: attendanceStatus })).max(500),
  }),
  z.object({
    type: z.literal('record_payment'),
    student: z.string(),
    amountNaira: z.number(),
    method: z.enum(['cash', 'bank_transfer', 'pos']),
    note: z.string().default(''),
  }),
  z.object({
    type: z.literal('add_students'),
    className: z.string(),
    rows: z
      .array(
        z.object({
          admissionNumber: z.string(),
          firstName: z.string(),
          lastName: z.string(),
          otherNames: z.string().default(''),
          gender: z.enum(['male', 'female', '']).default(''),
          parentName: z.string().default(''),
          parentPhone: z.string().default(''),
        }),
      )
      .max(500),
  }),
]);
export type ActionDraft = z.infer<typeof draftZod>;

/** JSON Schema for the AI's `changes`, limited to what this user may do. */
export function draftJsonSchema(types: ActionType[]) {
  const str = (description?: string) => ({ type: 'string', ...(description ? { description } : {}) });
  const obj = (properties: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
  const variants: Record<ActionType, unknown> = {
    enter_scores: obj({
      type: { type: 'string', enum: ['enter_scores'] },
      className: str('Class as listed in CLASSES, e.g. "SS 3 A"'),
      subjectName: str('Subject name as listed for that class'),
      rows: {
        type: 'array',
        items: obj({
          student: str('Student name as written in the file or message'),
          admissionNumber: str('Admission number if given, otherwise ""'),
          scores: { type: 'array', items: obj({ column: str('Score column key from SCORE COLUMNS, e.g. "ca1"'), value: { type: 'number' } }) },
        }),
      },
    }),
    mark_attendance: obj({
      type: { type: 'string', enum: ['mark_attendance'] },
      className: str('Class as listed in CLASSES'),
      date: str('YYYY-MM-DD; today unless the user said another day'),
      notifyParents: { type: 'boolean', description: 'Text parents of absent students (true unless the user says not to)' },
      rows: { type: 'array', items: obj({ student: str(), status: { type: 'string', enum: attendanceStatus.options } }) },
    }),
    record_payment: obj({
      type: { type: 'string', enum: ['record_payment'] },
      student: str('Student name or admission number'),
      amountNaira: { type: 'number', description: 'Amount paid, in naira' },
      method: { type: 'string', enum: ['cash', 'bank_transfer', 'pos'] },
      note: str('Short note, e.g. a teller number, or ""'),
    }),
    add_students: obj({
      type: { type: 'string', enum: ['add_students'] },
      className: str('Class as listed in CLASSES'),
      rows: {
        type: 'array',
        items: obj({
          admissionNumber: str(),
          firstName: str(),
          lastName: str('Surname'),
          otherNames: str('Middle names or ""'),
          gender: { type: 'string', enum: ['male', 'female', ''] },
          parentName: str('Parent or guardian name, or ""'),
          parentPhone: str('Parent phone, or ""'),
        }),
      },
    }),
  };
  return {
    type: 'array',
    description:
      'Changes to the school records the user asked you to make. Each one is shown to the user as a card to confirm; nothing is saved until they do. Empty unless the user clearly asked for a change.',
    items: { anyOf: types.map((t) => variants[t]) },
  };
}

/** What the page shows: a card to confirm, or the outcome once decided. */
export interface AgentProposal {
  id: string;
  type: ActionType;
  title: string;
  lines: string[];
  warnings: string[];
  count: number;
  confirmLabel: string;
  status: 'proposed' | 'done' | 'cancelled' | 'failed';
  /** After confirming: what was saved, or why it failed. */
  outcome?: string;
  href?: string;
}

/** Resolved, checked parameters stored with the proposal. Confirming runs exactly these. */
type Params =
  | { type: 'enter_scores'; termId: string; classId: string; subjectId: string; entries: { studentId: string; scores: Record<string, number> }[] }
  | { type: 'mark_attendance'; classId: string; date: string; notifyGuardians: boolean; entries: { studentId: string; status: z.infer<typeof attendanceStatus> }[] }
  | { type: 'record_payment'; invoiceId: string; studentName: string; amountKobo: number; method: 'cash' | 'bank_transfer' | 'pos'; note?: string }
  | {
      type: 'add_students';
      classId: string;
      rows: { admissionNumber: string; firstName: string; lastName: string; otherNames?: string; gender?: 'male' | 'female'; parentName?: string; parentPhone?: string }[];
    };

interface Prepared {
  title: string;
  params: Params;
  lines: string[];
  warnings: string[];
  count: number;
  confirmLabel: string;
}

// ------------------------------------------------------------ Matching names to records

/** "SS 3 A", "ss3a" and "SS3 A" are the same class. */
export const normLabel = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const classLabel = (c: { name: string; arm: string }) => (c.arm ? `${c.name} ${c.arm}` : c.name);

const WORD_NUMBERS: [RegExp, string][] = [
  [/\b(first|1st)\b/g, '1'],
  [/\b(second|2nd)\b/g, '2'],
  [/\b(third|3rd)\b/g, '3'],
  [/\b(fourth|4th)\b/g, '4'],
  [/continuous assessment|assessment|test|c\.a\.?/g, 'ca'],
  [/examination/g, 'exam'],
];

/** A score column heading as letters and digits, e.g. "1st C.A (20)" and "ca1" both give "ca|1". */
function columnShape(heading: string): string {
  let h = heading.toLowerCase().replace(/\(.*?\)/g, ' ');
  for (const [re, to] of WORD_NUMBERS) h = h.replace(re, ` ${to} `);
  const letters = h.replace(/[^a-z]/g, '');
  const digits = h.replace(/[^0-9]/g, '');
  return `${letters}|${digits}`;
}

/** Which score component a heading means, if any ("Total", "Grade" and "Name" mean none). */
export function componentFor(heading: string, components: AssessmentComponent[]): AssessmentComponent | null {
  const exact = components.find((c) => c.key.toLowerCase() === heading.trim().toLowerCase());
  if (exact) return exact;
  const shape = columnShape(heading);
  if (shape === '|') return null;
  return components.find((c) => columnShape(c.key) === shape || columnShape(c.label) === shape) ?? null;
}

const NAME_HEADINGS = ['name', 'studentname', 'student', 'fullname', 'names', 'nameofstudent', 'pupil', 'pupilname'];
const ADMISSION_HEADINGS = ['admissionnumber', 'admissionno', 'admno', 'adm', 'regno', 'regnumber', 'studentid', 'admission'];
const head = (h: string) => normLabel(h);

/** Reads a score spreadsheet into rows of student and scores. Null when it does not look like one. */
export function scoresFromTable(table: string[][], components: AssessmentComponent[]): ActionDraft & { type: 'enter_scores' } | null {
  const [header = [], ...body] = table;
  const nameCol = header.findIndex((h) => NAME_HEADINGS.includes(head(h)));
  const surnameCol = header.findIndex((h) => ['surname', 'lastname'].includes(head(h)));
  const firstCol = header.findIndex((h) => ['firstname', 'givenname', 'othernames'].includes(head(h)));
  const admCol = header.findIndex((h) => ADMISSION_HEADINGS.includes(head(h)));
  const scoreCols = header.map((h, i) => ({ i, c: componentFor(h, components) })).filter((x): x is { i: number; c: AssessmentComponent } => Boolean(x.c));
  if (!scoreCols.length || (nameCol < 0 && surnameCol < 0 && admCol < 0)) return null;
  const rows = body
    .map((r) => ({
      student: nameCol >= 0 ? (r[nameCol] ?? '') : [r[surnameCol] ?? '', firstCol >= 0 ? (r[firstCol] ?? '') : ''].join(' ').trim(),
      admissionNumber: admCol >= 0 ? (r[admCol] ?? '') : '',
      scores: scoreCols
        .filter(({ i }) => (r[i] ?? '').trim() !== '' && Number.isFinite(Number(r[i])))
        .map(({ i, c }) => ({ column: c.key, value: Number(r[i]) })),
    }))
    .filter((r) => (r.student || r.admissionNumber) && r.scores.length);
  return rows.length ? { type: 'enter_scores', className: '', subjectName: '', rows } : null;
}

/** Reads a class list spreadsheet (same columns as the student import, or close to them). */
export function studentsFromTable(table: string[][]): (ActionDraft & { type: 'add_students' }) | null {
  const [header = [], ...body] = table;
  const col = (...names: string[]) => header.findIndex((h) => names.includes(head(h)));
  const adm = col(...ADMISSION_HEADINGS);
  const first = col('firstname', 'givenname');
  const last = col('lastname', 'surname');
  const other = col('othernames', 'middlename', 'othername');
  const name = col(...NAME_HEADINGS);
  const gender = col('gender', 'sex');
  const pName = col('parentname', 'guardianname', 'parent', 'guardian', 'parentsname', 'fathername', 'mothername');
  const pPhone = col('parentphone', 'guardianphone', 'phone', 'phonenumber', 'parentsphone', 'gsm', 'mobile');
  if (adm < 0 || ((first < 0 || last < 0) && name < 0)) return null;
  const g = (v: string): 'male' | 'female' | '' => (/^m(ale)?$/i.test(v.trim()) ? 'male' : /^f(emale)?$/i.test(v.trim()) ? 'female' : '');
  const rows = body
    .map((r) => {
      let firstName = first >= 0 ? (r[first] ?? '') : '';
      let lastName = last >= 0 ? (r[last] ?? '') : '';
      let otherNames = other >= 0 ? (r[other] ?? '') : '';
      if (name >= 0 && (!firstName || !lastName)) {
        // Nigerian class lists usually put the surname first: "OBI Ada Chioma".
        const [s = '', f = '', ...rest] = (r[name] ?? '').split(/[\s,]+/).filter(Boolean);
        lastName = s;
        firstName = f;
        otherNames = rest.join(' ');
      }
      return {
        admissionNumber: (r[adm] ?? '').trim(),
        firstName,
        lastName,
        otherNames,
        gender: gender >= 0 ? g(r[gender] ?? '') : ('' as const),
        parentName: pName >= 0 ? (r[pName] ?? '') : '',
        parentPhone: pPhone >= 0 ? (r[pPhone] ?? '') : '',
      };
    })
    .filter((r) => r.admissionNumber || r.firstName || r.lastName);
  return rows.length ? { type: 'add_students', className: '', rows } : null;
}

// ------------------------------------------------------------ Service

export type Owner = string;
export const ownerOf = (u: { role: string; staffId?: string; guardianId?: string; studentId?: string }): Owner =>
  u.role === 'parent' ? `parent:${u.guardianId}` : u.role === 'student' ? `student:${u.studentId}` : `staff:${u.staffId}`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const more = (lines: string[]) => (lines.length > PREVIEW_LINES ? [...lines.slice(0, PREVIEW_LINES), `…and ${lines.length - PREVIEW_LINES} more`] : lines);
const prettyDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Changes LearnPeak AI can make, always in two steps: `propose` resolves names to records, checks the
 * user may make the change and stores what will happen; `confirm` then saves it through the same
 * services the normal pages use (so every check and alert still applies). Each row of
 * agent_actions is the audit trail: what was proposed, by whom, when it was confirmed, the result.
 */
@Injectable()
export class AgentActionsService {
  constructor(
    private readonly dbs: DbService,
    private readonly results: ResultsService,
    private readonly attendance: AttendanceService,
    private readonly fees: FeesService,
    private readonly guardians: GuardiansService,
  ) {}

  /** The classes this user can change, with their subjects and score columns. */
  async catalog(user: Principal): Promise<ClassCatalog[]> {
    return this.dbs.withSchool(user.schoolId, async (tx) => {
      const cls = await tx
        .select({ id: classes.id, name: classes.name, arm: classes.arm, formTeacherId: classes.formTeacherId, components: sections.components })
        .from(classes)
        .innerJoin(sections, eq(sections.id, classes.sectionId))
        .orderBy(asc(classes.sortOrder), asc(classes.name), asc(classes.arm));
      const links = await tx
        .select({ classId: classSubjects.classId, subject: subjects.name, teacherId: classSubjects.teacherId })
        .from(classSubjects)
        .innerJoin(subjects, eq(subjects.id, classSubjects.subjectId));
      const teacher = user.role === 'teacher';
      return cls
        .filter((c) => !teacher || c.formTeacherId === user.staffId || links.some((l) => l.classId === c.id && l.teacherId === user.staffId))
        .map((c) => ({
          label: classLabel(c),
          components: c.components,
          subjects: links.filter((l) => l.classId === c.id && (!teacher || l.teacherId === user.staffId)).map((l) => l.subject),
          allSubjects: links.filter((l) => l.classId === c.id).map((l) => l.subject),
        }));
    });
  }

  /** Class names, subjects and score columns the AI needs to describe a change correctly. */
  async context(user: Principal): Promise<string> {
    const list = await this.catalog(user);
    if (!list.length) return '(No classes.)';
    return list
      .map((c) => `- ${c.label}: subjects ${c.subjects.join(', ') || 'none you take'}; SCORE COLUMNS ${c.components.map((k) => `${k.key} (${k.label}, max ${k.maxScore})`).join(', ')}`)
      .join('\n');
  }

  /** Turns a draft into a stored proposal for the user to confirm, or says plainly why it cannot. */
  async propose(user: Principal, portal: Portal, draft: ActionDraft, meta: { source: 'ai' | 'offline'; fileId?: string }): Promise<AgentProposal | { problem: string }> {
    if (!ACTIONS_FOR[portal].includes(draft.type)) return { problem: 'Only school leadership can do that through LearnPeak AI.' };
    try {
      const prepared = await this.dbs.withSchool(user.schoolId, (tx) => this.prepare(tx, user, draft));
      const [row] = await this.dbs.withSchool(user.schoolId, (tx) =>
        tx
          .insert(agentActions)
          .values({
            schoolId: user.schoolId,
            owner: ownerOf(user),
            staffId: user.staffId,
            type: draft.type,
            title: prepared.title,
            params: prepared.params as unknown as Record<string, unknown>,
            preview: { lines: prepared.lines, warnings: prepared.warnings, count: prepared.count, confirmLabel: prepared.confirmLabel, href: this.href(prepared.params, portal) },
            source: meta.source,
            fileId: meta.fileId,
          })
          .returning(),
      );
      return this.toProposal(row);
    } catch (err) {
      if (err instanceof HttpException && err.getStatus() < 500) return { problem: (err as Error).message };
      throw err;
    }
  }

  private async prepare(tx: Tx, user: Principal, d: ActionDraft): Promise<Prepared> {
    switch (d.type) {
      case 'enter_scores':
        return this.prepareScores(tx, user, d);
      case 'mark_attendance':
        return this.prepareAttendance(tx, user, d);
      case 'record_payment':
        return this.preparePayment(tx, d);
      case 'add_students':
        return this.prepareStudents(tx, d);
    }
  }

  private async findClass(tx: Tx, name: string) {
    const all = await tx.select().from(classes);
    const want = normLabel(name);
    if (!want) throw new BadRequestException('Which class is this for? Say it like “SS 3 A”.');
    const exact = all.filter((c) => normLabel(classLabel(c)) === want);
    if (exact.length === 1) return exact[0];
    // "SS 3" when the school has only one SS 3 arm.
    const byName = all.filter((c) => normLabel(c.name) === want);
    if (byName.length === 1) return byName[0];
    if (byName.length > 1) throw new BadRequestException(`Which arm of ${name}? ${byName.map(classLabel).join(', ')}.`);
    throw new BadRequestException(`I could not find a class called “${name}”.`);
  }

  private async currentTerm(tx: Tx) {
    const [term] = await tx.select().from(terms).where(eq(terms.isCurrent, true)).limit(1);
    if (!term) throw new BadRequestException('There is no current term yet. Set one under School setup first.');
    return term;
  }

  private async roster(tx: Tx, classId: string) {
    const rows = await tx.select().from(students).where(eq(students.classId, classId)).orderBy(asc(students.lastName), asc(students.firstName));
    return rows.map((s) => ({ studentId: s.id, admissionNumber: s.admissionNumber, name: `${s.lastName} ${s.firstName}` }));
  }

  private async prepareScores(tx: Tx, user: Principal, d: ActionDraft & { type: 'enter_scores' }): Promise<Prepared> {
    const cls = await this.findClass(tx, d.className);
    const linked = await tx
      .select({ id: subjects.id, name: subjects.name, code: subjects.code })
      .from(classSubjects)
      .innerJoin(subjects, eq(subjects.id, classSubjects.subjectId))
      .where(eq(classSubjects.classId, cls.id));
    const want = normLabel(d.subjectName);
    const subject = linked.find((s) => normLabel(s.name) === want || normLabel(s.code) === want) ?? linked.find((s) => want && normLabel(s.name).startsWith(want));
    if (!subject) throw new BadRequestException(d.subjectName ? `${classLabel(cls)} does not take “${d.subjectName}”.` : `Which subject are these scores for?`);
    await assertTeachesSubject(tx, user, cls.id, subject.id);
    const term = await this.currentTerm(tx);
    const [section] = await tx.select({ components: sections.components }).from(sections).where(eq(sections.id, cls.sectionId));
    const components = section.components;

    const read: ReadRow[] = d.rows.map((r, i) => {
      const scores: Record<string, number> = {};
      for (const s of r.scores) {
        const c = componentFor(s.column, components);
        if (c) scores[c.key] = s.value;
      }
      return { line: i + 1, name: r.student, admissionNumber: r.admissionNumber || null, scores };
    });
    const roster = await this.roster(tx, cls.id);
    const match = matchReadRows(roster, read, components);
    const entries = match.matches.filter((m) => Object.keys(m.scores).length).map((m) => ({ studentId: m.studentId, scores: m.scores }));
    if (!entries.length) throw new BadRequestException(`None of the names matched a student in ${classLabel(cls)}, so there is nothing to save.`);

    const name = new Map(roster.map((s) => [s.studentId, s.name]));
    const label = new Map(components.map((c) => [c.key, c.label]));
    const lines = entries.map((e) => `${name.get(e.studentId)}: ${Object.entries(e.scores).map(([k, v]) => `${label.get(k)} ${v}`).join(', ')}`);
    const warnings: string[] = [];
    const lowConfidence = match.matches.filter((m) => m.confidence !== 'high');
    if (lowConfidence.length) warnings.push(`Check ${plural(lowConfidence.length, 'name')} matched loosely: ${lowConfidence.slice(0, 4).map((m) => `“${m.nameAsWritten}” → ${name.get(m.studentId)}`).join('; ')}.`);
    const bad = match.matches.flatMap((m) => m.issues.filter((x) => x.includes('the most is')).map((x) => `${name.get(m.studentId)}: ${x}`));
    if (bad.length) warnings.push(`Left out (over the maximum): ${bad.slice(0, 4).join('; ')}.`);
    if (match.unmatched.length) warnings.push(`Not in ${classLabel(cls)}, so skipped: ${match.unmatched.slice(0, 5).map((r) => r.name || r.admissionNumber).join(', ')}.`);
    warnings.push('Scores already saved in other columns are kept.');
    return {
      title: `Enter ${subject.name} scores for ${classLabel(cls)}, ${term.name}`,
      params: { type: 'enter_scores', termId: term.id, classId: cls.id, subjectId: subject.id, entries },
      lines: more(lines),
      warnings,
      count: entries.length,
      confirmLabel: `Save scores for ${plural(entries.length, 'student')}`,
    };
  }

  private async prepareAttendance(tx: Tx, user: Principal, d: ActionDraft & { type: 'mark_attendance' }): Promise<Prepared> {
    const cls = d.className.trim() ? await this.findClass(tx, d.className) : await this.classOf(tx, d.rows.map((r) => r.student));
    await assertTeachesClass(tx, user, cls.id);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : todayInLagos();
    if (date > todayInLagos()) throw new BadRequestException('You cannot take the register for a future date.');
    const roster = await this.roster(tx, cls.id);
    const entries: { studentId: string; status: z.infer<typeof attendanceStatus> }[] = [];
    const missed: string[] = [];
    for (const r of d.rows) {
      const best = this.bestStudent(roster, r.student);
      if (!best || entries.some((e) => e.studentId === best.studentId)) missed.push(r.student);
      else entries.push({ studentId: best.studentId, status: r.status });
    }
    if (!entries.length) throw new BadRequestException(`None of those names matched a student in ${classLabel(cls)}.`);
    const name = new Map(roster.map((s) => [s.studentId, s.name]));
    const word = { present: 'present', absent: 'absent', late: 'late', excused: 'excused' };
    const lines = entries.map((e) => `${name.get(e.studentId)}: ${word[e.status]}`);
    const warnings: string[] = [];
    if (missed.length) warnings.push(`Not found in ${classLabel(cls)}: ${missed.join(', ')}.`);
    const absent = entries.filter((e) => e.status === 'absent').length;
    const notify = d.notifyParents && date === todayInLagos();
    if (absent && notify) warnings.push(`Parents of ${plural(absent, 'absent student')} will get a text, as when you mark the register yourself.`);
    warnings.push('Students not listed here keep what the register already says.');
    return {
      title: `Mark the ${classLabel(cls)} register for ${date === todayInLagos() ? 'today' : prettyDate(date)}`,
      params: { type: 'mark_attendance', classId: cls.id, date, notifyGuardians: notify, entries },
      lines: more(lines),
      warnings,
      count: entries.length,
      confirmLabel: 'Save register',
    };
  }

  /** When no class is named: the one class all the named students are in. */
  private async classOf(tx: Tx, names: string[]) {
    const pool = await tx
      .select({ classId: students.classId, admissionNumber: students.admissionNumber, firstName: students.firstName, lastName: students.lastName })
      .from(students);
    const people = pool.map((p) => ({ ...p, name: `${p.lastName} ${p.firstName}` }));
    const found = names.map((n) => this.bestStudent(people, n)?.classId).filter((c): c is string => Boolean(c));
    const ids = [...new Set(found)];
    if (ids.length !== 1) throw new BadRequestException('Which class is this register for? Say it like “Mark Ada Obi absent in SS 3 A”.');
    const [cls] = await tx.select().from(classes).where(eq(classes.id, ids[0]));
    return cls;
  }

  private bestStudent<T extends { name: string; admissionNumber: string }>(pool: T[], who: string): T | null {
    const adm = normLabel(who);
    const byNumber = pool.find((s) => adm.length >= 3 && normLabel(s.admissionNumber) === adm);
    if (byNumber) return byNumber;
    const scored = pool.map((s) => ({ s, score: nameSimilarity(who, s.name) })).sort((a, b) => b.score - a.score);
    if (!scored.length || scored[0].score < 0.75) return null;
    // Two students with similar names (siblings): too close to pick one.
    if (scored[1] && scored[1].score >= scored[0].score - 0.05) return null;
    return scored[0].s;
  }

  private async preparePayment(tx: Tx, d: ActionDraft & { type: 'record_payment' }): Promise<Prepared> {
    const amountKobo = Math.round(d.amountNaira * 100);
    if (!(amountKobo > 0)) throw new BadRequestException('How much was paid?');
    const term = await this.currentTerm(tx);
    const pool = await tx
      .select({ id: students.id, firstName: students.firstName, lastName: students.lastName, admissionNumber: students.admissionNumber, cls: classes.name, arm: classes.arm })
      .from(students)
      .leftJoin(classes, eq(classes.id, students.classId));
    const best = this.bestStudent(
      pool.map((p) => ({ ...p, name: `${p.lastName} ${p.firstName}` })),
      d.student,
    );
    if (!best) {
      const people = pool.map((p) => ({ ...p, score: nameSimilarity(d.student, `${p.lastName} ${p.firstName}`) })).sort((a, b) => b.score - a.score);
      const close = people.filter((p) => p.score >= 0.75 && p.score >= people[0].score - 0.05).slice(0, 4);
      if (close.length > 1) {
        const list = close.map((p) => `${p.firstName} ${p.lastName} (${p.admissionNumber}${p.cls ? `, ${classLabel({ name: p.cls, arm: p.arm ?? '' })}` : ''})`).join(' or ');
        throw new BadRequestException(`More than one student matches “${d.student}”: ${list}. Say it again with the admission number.`);
      }
      throw new BadRequestException(`I could not find a student called “${d.student}”. Use their full name or admission number.`);
    }
    const [inv] = await tx.select().from(invoices).where(and(eq(invoices.studentId, best.id), eq(invoices.termId, term.id)));
    if (!inv) throw new BadRequestException(`${best.firstName} ${best.lastName} has no bill for ${term.name} yet.`);
    const balance = inv.totalKobo - inv.paidKobo;
    if (balance <= 0) throw new BadRequestException(`${best.firstName} ${best.lastName}’s ${term.name} bill is already fully paid.`);
    if (amountKobo > balance) throw new BadRequestException(`That is more than the balance of ${formatNaira(balance)} on ${best.firstName}’s bill.`);
    const method = { cash: 'Cash', bank_transfer: 'Bank transfer', pos: 'POS' }[d.method];
    const studentName = `${best.firstName} ${best.lastName}`;
    return {
      title: `Record a ${formatNaira(amountKobo)} payment for ${studentName}`,
      params: { type: 'record_payment', invoiceId: inv.id, studentName, amountKobo, method: d.method, note: d.note || undefined },
      lines: [
        `${studentName} (${best.admissionNumber}${best.cls ? `, ${classLabel({ name: best.cls, arm: best.arm ?? '' })}` : ''})`,
        `${method}: ${formatNaira(amountKobo)}${d.note ? ` · ${d.note}` : ''}`,
        `Bill ${inv.number}: balance goes from ${formatNaira(balance)} to ${formatNaira(balance - amountKobo)}`,
      ],
      warnings: ['The parent gets a receipt by text, as when you record it on the Fees page.'],
      count: 1,
      confirmLabel: 'Record payment',
    };
  }

  private async prepareStudents(tx: Tx, d: ActionDraft & { type: 'add_students' }): Promise<Prepared> {
    const cls = await this.findClass(tx, d.className);
    const warnings: string[] = [];
    const rows: Extract<Params, { type: 'add_students' }>['rows'] = [];
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const r of d.rows) {
      const admissionNumber = r.admissionNumber.trim();
      const who = `${r.firstName} ${r.lastName}`.trim() || admissionNumber;
      if (!admissionNumber || !r.firstName.trim() || !r.lastName.trim()) {
        problems.push(`${who || 'A row'} is missing an admission number, first name or surname`);
        continue;
      }
      if (seen.has(admissionNumber.toUpperCase())) {
        problems.push(`${admissionNumber} appears twice`);
        continue;
      }
      seen.add(admissionNumber.toUpperCase());
      let parentPhone: string | undefined;
      if (r.parentPhone.trim()) {
        if (!normalizeNigerianPhone(r.parentPhone)) problems.push(`${who}: “${r.parentPhone}” is not a Nigerian mobile number, so no parent is linked`);
        else if (!r.parentName.trim()) problems.push(`${who}: parent phone without a parent name, so no parent is linked`);
        else parentPhone = r.parentPhone.trim();
      }
      rows.push({
        admissionNumber,
        firstName: r.firstName.trim(),
        lastName: r.lastName.trim(),
        otherNames: r.otherNames.trim() || undefined,
        gender: r.gender || undefined,
        parentName: parentPhone ? r.parentName.trim() : undefined,
        parentPhone,
      });
    }
    const existing = rows.length
      ? await tx.select({ admissionNumber: students.admissionNumber }).from(students).where(inArray(students.admissionNumber, rows.map((r) => r.admissionNumber)))
      : [];
    const already = new Set(existing.map((e) => e.admissionNumber));
    const fresh = rows.filter((r) => !already.has(r.admissionNumber));
    if (already.size) warnings.push(`Already on the roll, left as they are: ${[...already].slice(0, 6).join(', ')}${already.size > 6 ? '…' : ''}.`);
    if (problems.length) warnings.push(...problems.slice(0, 4));
    if (!fresh.length) throw new BadRequestException(already.size ? 'Everyone in that list is already on the roll.' : 'I could not find any complete student rows to add.');
    const parents = fresh.filter((r) => r.parentPhone).length;
    if (parents) warnings.push(`${plural(parents, 'parent')} will be linked so they can sign in to the parent portal.`);
    return {
      title: `Add ${plural(fresh.length, 'student')} to ${classLabel(cls)}`,
      params: { type: 'add_students', classId: cls.id, rows: fresh },
      lines: more(fresh.map((r) => `${r.lastName} ${r.firstName}${r.otherNames ? ` ${r.otherNames}` : ''} (${r.admissionNumber})${r.parentName ? ` · parent ${r.parentName}` : ''}`)),
      warnings,
      count: fresh.length,
      confirmLabel: `Add ${plural(fresh.length, 'student')}`,
    };
  }

  // ------------------------------------------------------------ Confirm, cancel, history

  async confirm(user: Principal, id: string): Promise<AgentProposal> {
    const row = await this.own(user, id);
    if (row.status !== 'proposed') return this.toProposal(row);
    if (Date.now() - row.createdAt.getTime() > PROPOSAL_TTL_MS) throw new GoneException('This change is more than a day old. Ask LearnPeak AI again so it uses today’s records.');
    if (LEADERSHIP_ONLY.includes(row.type as ActionType) && user.role === 'teacher') throw new ForbiddenException('Only school leadership can do that');

    // Claim it first, so a double tap cannot save twice.
    const [claimed] = await this.dbs.withSchool(user.schoolId, (tx) =>
      tx
        .update(agentActions)
        .set({ status: 'done', decidedAt: new Date() })
        .where(and(eq(agentActions.id, id), eq(agentActions.status, 'proposed')))
        .returning(),
    );
    if (!claimed) return this.toProposal(await this.own(user, id));

    let result: Record<string, unknown>;
    try {
      result = await this.execute(user, row.params as unknown as Params);
    } catch (err) {
      const message = err instanceof HttpException ? (err as Error).message : 'Something went wrong while saving. Nothing was changed.';
      const [failed] = await this.dbs.withSchool(user.schoolId, (tx) =>
        tx.update(agentActions).set({ status: 'failed', error: message }).where(eq(agentActions.id, id)).returning(),
      );
      if (!(err instanceof HttpException)) throw err;
      return this.toProposal(failed);
    }
    const [done] = await this.dbs.withSchool(user.schoolId, (tx) => tx.update(agentActions).set({ result }).where(eq(agentActions.id, id)).returning());
    return this.toProposal(done);
  }

  async cancel(user: Principal, id: string): Promise<AgentProposal> {
    const row = await this.own(user, id);
    if (row.status !== 'proposed') return this.toProposal(row);
    const [done] = await this.dbs.withSchool(user.schoolId, (tx) =>
      tx.update(agentActions).set({ status: 'cancelled', decidedAt: new Date() }).where(eq(agentActions.id, id)).returning(),
    );
    return this.toProposal(done);
  }

  /** The audit log: leadership sees every change made through LearnPeak AI; a teacher sees their own. */
  async history(user: Principal) {
    return this.dbs.withSchool(user.schoolId, async (tx) => {
      const where = user.role === 'teacher' ? eq(agentActions.owner, ownerOf(user)) : undefined;
      const list = await tx
        .select({ a: agentActions, by: staff.fullName })
        .from(agentActions)
        .leftJoin(staff, eq(staff.id, agentActions.staffId))
        .where(where)
        .orderBy(desc(agentActions.createdAt))
        .limit(50);
      return list.map(({ a, by }) => ({
        id: a.id,
        type: a.type,
        title: a.title,
        status: a.status,
        count: a.preview.count,
        source: a.source,
        by: by ?? 'Former staff',
        createdAt: a.createdAt.toISOString(),
        decidedAt: a.decidedAt?.toISOString() ?? null,
        outcome: this.outcome(a),
      }));
    });
  }

  private async own(user: Principal, id: string) {
    const [row] = await this.dbs.withSchool(user.schoolId, (tx) =>
      tx.select().from(agentActions).where(and(eq(agentActions.id, id), eq(agentActions.owner, ownerOf(user)))),
    );
    if (!row) throw new NotFoundException('That change was not found');
    return row;
  }

  private async execute(user: Principal, p: Params): Promise<Record<string, unknown>> {
    switch (p.type) {
      case 'enter_scores': {
        // Keep what is already saved in the other columns (e.g. CA scores when the file has only the exam).
        const sheet = await this.results.scoreSheet(user, p.termId, p.classId, p.subjectId);
        const saved = new Map(sheet.rows.map((r) => [r.studentId, r.scores ?? {}]));
        const entries = p.entries.map((e) => ({ studentId: e.studentId, scores: { ...saved.get(e.studentId), ...e.scores } }));
        const r = await this.results.saveScores(user, p.termId, p.classId, p.subjectId, entries);
        return { saved: r.saved };
      }
      case 'mark_attendance': {
        const r = await this.attendance.saveRegister(user, p.classId, p.date, p.entries, p.notifyGuardians);
        return { ...r };
      }
      case 'record_payment': {
        const note = ['Recorded through LearnPeak AI', p.note].filter(Boolean).join(': ');
        const r = await this.fees.recordManualPayment(user, p.invoiceId, { amountKobo: p.amountKobo, method: p.method, note });
        return { invoiceId: p.invoiceId, balanceKobo: r.totalKobo - r.paidKobo };
      }
      case 'add_students':
        return this.dbs.withSchool(user.schoolId, async (tx) => {
          const [cls] = await tx.select({ id: classes.id }).from(classes).where(eq(classes.id, p.classId));
          if (!cls) throw new NotFoundException('That class no longer exists');
          await assertStudentRoom(tx, user.schoolId, p.rows.length);
          const inserted = await tx
            .insert(students)
            .values(
              p.rows.map((r) => ({
                schoolId: user.schoolId,
                classId: p.classId,
                admissionNumber: r.admissionNumber,
                firstName: r.firstName,
                lastName: r.lastName,
                otherNames: r.otherNames,
                gender: r.gender,
              })),
            )
            .onConflictDoNothing({ target: [students.schoolId, students.admissionNumber] })
            .returning({ id: students.id, admissionNumber: students.admissionNumber });
          const byAdmission = new Map(inserted.map((s) => [s.admissionNumber, s.id]));
          let parentsLinked = 0;
          for (const r of p.rows) {
            const studentId = byAdmission.get(r.admissionNumber);
            if (!studentId || !r.parentPhone || !r.parentName) continue;
            const g = await this.guardians.upsert(tx, user.schoolId, { fullName: r.parentName, phone: r.parentPhone });
            await this.guardians.link(tx, user.schoolId, g.id, studentId);
            parentsLinked++;
          }
          return { added: inserted.length, parentsLinked };
        });
    }
  }

  private outcome(row: typeof agentActions.$inferSelect): string | undefined {
    if (row.status === 'cancelled') return 'Cancelled. Nothing was changed.';
    if (row.status === 'failed') return `Not saved: ${row.error ?? 'something went wrong'}`;
    if (row.status !== 'done' || !row.result) return undefined;
    const r = row.result as Record<string, number>;
    switch (row.type as ActionType) {
      case 'enter_scores':
        return `Saved scores for ${plural(r.saved, 'student')}.`;
      case 'mark_attendance':
        return `Register saved for ${plural(r.saved, 'student')}${r.parentsAlerted ? `; ${plural(r.parentsAlerted, 'parent')} texted` : ''}.`;
      case 'record_payment':
        return `Payment recorded. Balance now ${formatNaira(r.balanceKobo)}.`;
      case 'add_students':
        return `Added ${plural(r.added, 'student')}${r.parentsLinked ? ` and linked ${plural(r.parentsLinked, 'parent')}` : ''}.`;
    }
  }

  /** Where to see the change afterwards, in the portal the user is in. */
  private href(p: Params, portal: Portal): string {
    const admin = portal === 'admin';
    switch (p.type) {
      case 'enter_scores':
        return admin ? '/admin/results' : `/teacher/scores?class=${p.classId}&subject=${p.subjectId}`;
      case 'mark_attendance':
        return admin ? '/admin/attendance' : '/teacher/attendance';
      case 'record_payment':
        return '/admin/fees';
      case 'add_students':
        return '/admin/students';
    }
  }

  toProposal(row: typeof agentActions.$inferSelect): AgentProposal {
    return {
      id: row.id,
      type: row.type as ActionType,
      title: row.title,
      lines: row.preview.lines,
      warnings: row.preview.warnings,
      count: row.preview.count,
      confirmLabel: row.preview.confirmLabel ?? 'Confirm',
      status: row.status,
      outcome: this.outcome(row),
      href: row.status === 'done' ? row.preview.href : undefined,
    };
  }
}
