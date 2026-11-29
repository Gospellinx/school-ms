import type { AssessmentComponent } from '@school-ms/core';
import { ActionDraft, ActionType, normLabel, scoresFromTable, studentsFromTable } from './agent.actions';

/** The classes a staff member can change, for reading class and subject names out of a message. */
export interface ClassCatalog {
  label: string;
  components: AssessmentComponent[];
  /** Subjects this user enters scores for in the class. */
  subjects: string[];
  /** Every subject the class takes, to recognise one the user does not teach. */
  allSubjects: string[];
}

export interface OfflineFile {
  fileName: string;
  table: string[][] | null;
}

export type OfflineIntent = { drafts: ActionDraft[]; ask?: undefined } | { drafts: []; ask: string };

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** The class named in the message: the longest label that appears, so "SS 3 A" wins over "SS 3". */
export function classIn(message: string, catalog: ClassCatalog[]): ClassCatalog | null {
  const m = normLabel(message);
  const hits = catalog.filter((c) => m.includes(normLabel(c.label))).sort((a, b) => normLabel(b.label).length - normLabel(a.label).length);
  return hits[0] ?? null;
}

/** The subject named in the message, allowing short forms like "maths" or "Eng". */
export function subjectIn(message: string, subjectsList: string[]): string | null {
  const m = normLabel(message);
  const exact = subjectsList.filter((s) => m.includes(normLabel(s))).sort((a, b) => b.length - a.length)[0];
  if (exact) return exact;
  const ws = words(message).filter((w) => w.length >= 3);
  return subjectsList.find((s) => ws.some((w) => normLabel(s).startsWith(w.replace(/s$/, '')))) ?? null;
}

const AMOUNT = /(?:₦|\bngn\s?|\bn(?=\d))?\s?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand)?\b(?!\s*(?:%|am|pm))/i;

/**
 * Practice mode (no AI key): recognises the most common requests to change records, in plain
 * words, and turns them into drafts. With AI on, Claude does this instead and understands far more.
 */
export function offlineIntent(message: string, files: OfflineFile[], allowed: ActionType[], catalog: ClassCatalog[]): OfflineIntent {
  const text = message.trim();
  const lower = text.toLowerCase();
  const table = files.find((f) => f.table && f.table.length > 1);

  // A spreadsheet: scores or a class list.
  if (table?.table && (allowed.includes('enter_scores') || allowed.includes('add_students'))) {
    const only = catalog.length === 1 ? catalog[0] : null;
    const cls = classIn(text, catalog) ?? only;
    const wantsStudents = /\b(add|enrol|enroll|admit|register|new)\b.*\b(students?|pupils?|class list|names)\b|\bclass list\b/i.test(lower);
    const asStudents = allowed.includes('add_students') ? studentsFromTable(table.table) : null;
    const asScores = allowed.includes('enter_scores') && cls ? scoresFromTable(table.table, cls.components) : null;
    if (wantsStudents && asStudents) {
      if (!cls) return { drafts: [], ask: `Which class should I add the students in ${table.fileName} to? Say it like “Add these students to JSS 1 A”.` };
      return { drafts: [{ ...asStudents, className: cls.label }] };
    }
    if (asScores && cls) {
      const subject = subjectIn(text, cls.allSubjects) ?? (cls.subjects.length === 1 ? cls.subjects[0] : null);
      if (!subject) return { drafts: [], ask: `Which subject are the scores in ${table.fileName} for? Say it like “Enter these as ${cls.label} Mathematics scores”.` };
      return { drafts: [{ ...asScores, className: cls.label, subjectName: subject }] };
    }
    if (!cls && allowed.includes('enter_scores')) {
      return { drafts: [], ask: `Which class and subject is ${table.fileName} for? Say it like “Enter these as SS 3 A Mathematics scores”${allowed.includes('add_students') ? ', or “Add these students to JSS 1 A”' : ''}.` };
    }
    if (asStudents && cls && !asScores) return { drafts: [{ ...asStudents, className: cls.label }] };
  }

  // "Record a payment of ₦50,000 cash for Ada Obi", "Ada Obi paid 50k by transfer".
  const paymentWords = /\b(paid|payment|pays)\b/i.test(lower) || (/\brecord\b/i.test(lower) && /(₦|\bnaira\b|\b(cash|pos|transfer)\b)/i.test(lower));
  if (allowed.includes('record_payment') && paymentWords) {
    const amt = AMOUNT.exec(text.replace(/\b(ss|jss|pry|primary|basic|year|class)\s?\d+\b/gi, ' '));
    const name =
      /\b(?:for|from)\s+([A-Za-z][A-Za-z.'\- ]*?)(?=\s+(?:in|by|via|with|today|yesterday|cash|pos|transfer|bank|of|₦|\d)\b|[.,!?]|$)/i.exec(text)?.[1] ??
      /^(?:please\s+)?([A-Za-z][A-Za-z.'\- ]*?)\s+(?:has\s+|just\s+)?paid\b/i.exec(text)?.[1];
    // "Temitope Ibe's mum paid" means Temitope Ibe.
    const who = name?.replace(/['’]s?\s+(mum|mom|mother|dad|father|parent|parents|guardian|uncle|aunt|aunty|sponsor)\b.*$/i, '').replace(/['’]s$/i, '').trim();
    const teller = /\b(teller|ref(?:erence)?|receipt)\s*(?:no\.?|number|#)?\s*:?\s*([A-Za-z0-9-]{3,})/i.exec(text);
    if (amt && who && !/^(a|the|school|fees?)$/i.test(who)) {
      const amountNaira = Number(amt[1].replace(/,/g, '')) * (amt[2] ? 1000 : 1);
      const method = /\bpos\b/i.test(lower) ? 'pos' : /\b(transfer|bank)\b/i.test(lower) ? 'bank_transfer' : 'cash';
      return { drafts: [{ type: 'record_payment', student: who, amountNaira, method, note: teller ? `${teller[1].toLowerCase() === 'teller' ? 'Teller' : 'Ref'} ${teller[2]}` : '' }] };
    }
    if (/\brecord\b/i.test(lower)) return { drafts: [], ask: 'Tell me who paid, how much and how. For example: “Record ₦50,000 cash for Ada Obi”.' };
  }

  // "Mark Ada Obi and Bayo Ade absent today".
  if (allowed.includes('mark_attendance')) {
    const m = /\bmark\s+(.+?)\s+(?:as\s+)?(absent|late|present|excused)\b/i.exec(text);
    if (m) {
      const cls = classIn(text, catalog);
      let names = m[1];
      if (cls) names = names.replace(new RegExp(`\\b(in|from)\\s+${cls.label.replace(/\s+/g, '\\s*')}\\b`, 'i'), '');
      const list = names
        .split(/,|\band\b|&/i)
        .map((n) => n.replace(/\b(in|from)\s*$/i, '').trim())
        .filter(Boolean);
      if (list.length) {
        const status = m[2].toLowerCase() as 'absent' | 'late' | 'present' | 'excused';
        return { drafts: [{ type: 'mark_attendance', className: cls?.label ?? '', date: '', notifyParents: !/\b(don'?t|do not|no)\s+(text|sms|tell|notify)/i.test(lower), rows: list.map((student) => ({ student, status })) }] };
      }
    }
  }

  return { drafts: [] };
}
