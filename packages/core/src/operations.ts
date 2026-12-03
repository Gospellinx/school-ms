/**
 * Pure rules for the school-operations features: plans and billing, payroll, scratch cards,
 * timetables, points and badges. No database access, so they are easy to test.
 */

// ---------------------------------------------------------------- Plans

/** Feature groups a plan can unlock. `core` is in every plan. */
export const PLAN_MODULES = ['core', 'fees', 'cbt', 'messaging', 'operations', 'ai', 'autopilot', 'learning'] as const;
export type PlanModule = (typeof PLAN_MODULES)[number];

export interface PlanLike {
  key: string;
  modules: string[];
  studentLimit: number | null;
}

export interface SchoolPlanState {
  planKey: string;
  trialEndsAt: Date | null;
  paidUntil: string | null;
}

export interface EffectivePlan {
  /** The plan whose rules apply now: 'trial' (everything), a paid plan, or 'free'. */
  key: string;
  modules: PlanModule[];
  studentLimit: number | null;
  /** trial, active, grace (paid period ended, a few days to pay), lapsed (fell back to free) or free. */
  status: 'trial' | 'active' | 'grace' | 'lapsed' | 'free';
  trialEndsAt: Date | null;
  paidUntil: string | null;
}

/** Days after a paid term ends before the school falls back to the free plan. */
export const BILLING_GRACE_DAYS = 14;

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Works out which plan applies today. A trial with no end date is a complimentary account set up
 * by LearnPeak (pilot schools). A paid plan stays on for BILLING_GRACE_DAYS after its period ends.
 */
export function effectivePlan(school: SchoolPlanState, plans: PlanLike[], today: string, now = new Date()): EffectivePlan {
  const free = plans.find((p) => p.key === 'free');
  const freePlan = (status: EffectivePlan['status']): EffectivePlan => ({
    key: 'free',
    modules: (free?.modules ?? ['core']) as PlanModule[],
    studentLimit: free?.studentLimit ?? 50,
    status,
    trialEndsAt: school.trialEndsAt,
    paidUntil: school.paidUntil,
  });
  if (school.planKey === 'trial') {
    if (!school.trialEndsAt || school.trialEndsAt > now) {
      return { key: 'trial', modules: [...PLAN_MODULES], studentLimit: null, status: 'trial', trialEndsAt: school.trialEndsAt, paidUntil: school.paidUntil };
    }
    return freePlan('lapsed');
  }
  if (school.planKey === 'free') return freePlan('free');
  const plan = plans.find((p) => p.key === school.planKey);
  if (!plan) return freePlan('lapsed');
  const base = { key: plan.key, modules: plan.modules as PlanModule[], studentLimit: plan.studentLimit, trialEndsAt: school.trialEndsAt, paidUntil: school.paidUntil };
  if (school.paidUntil && today <= school.paidUntil) return { ...base, status: 'active' };
  if (school.paidUntil && today <= addDays(school.paidUntil, BILLING_GRACE_DAYS)) return { ...base, status: 'grace' };
  return freePlan('lapsed');
}

/** A term's bill: price per student times students, with at least one student charged. */
export function termBillKobo(priceKobo: number, students: number): number {
  return priceKobo * Math.max(1, students);
}

/** A partner's commission on a bill, rounded down to the kobo. Only in the school's first year. */
export function partnerCommissionKobo(amountKobo: number, pct: number, schoolCreatedAt: Date, billedAt: Date): number {
  const oneYear = 365 * 24 * 60 * 60 * 1000;
  if (billedAt.getTime() - schoolCreatedAt.getTime() > oneYear) return 0;
  return Math.floor((amountKobo * Math.min(100, Math.max(0, pct))) / 100);
}

/** Next end of a school term from a date: terms end in mid-December, early April and late July. */
export function nextTermEnd(today: string): string {
  const year = Number(today.slice(0, 4));
  const ends = [`${year}-04-10`, `${year}-07-31`, `${year}-12-20`, `${year + 1}-04-10`];
  return ends.find((e) => e >= today) ?? `${year + 1}-04-10`;
}

/** A referral code from a partner's name: letters only, upper case, plus four random characters. */
export function partnerCode(name: string, random: () => number = Math.random): string {
  const letters = name.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 5) || 'LP';
  return `${letters}${randomChars(4, random)}`;
}

// ---------------------------------------------------------------- Scratch cards

const SAFE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChars(n: number, random: () => number, alphabet = SAFE): string {
  let out = '';
  for (let i = 0; i < n; i++) out += alphabet[Math.floor(random() * alphabet.length)];
  return out;
}

/** A 12-digit scratch-card PIN, shown in groups of four. */
export function scratchPin(random: () => number = Math.random): string {
  return randomChars(12, random, '0123456789');
}

/** Serial like LP-2627-1-000123: school-year, term number, running number. */
export function scratchSerial(sessionName: string, termNumber: number, n: number): string {
  const years = sessionName.match(/\d{2}(\d{2})\D+\d{2}(\d{2})/);
  const tag = years ? `${years[1]}${years[2]}` : sessionName.replace(/\W/g, '').slice(-4);
  return `LP-${tag}-${termNumber}-${String(n).padStart(6, '0')}`;
}

export function formatPin(pin: string): string {
  return pin.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Lets families type the PIN with spaces or dashes. */
export function cleanPin(input: string): string {
  return input.replace(/[\s-]/g, '');
}

// ---------------------------------------------------------------- Payroll

export interface PayLineInput {
  name: string;
  amountKobo: number;
}

/** Nigerian pension: 8% of basic + housing + transport, paid by the employee. */
export const PENSION_EMPLOYEE_RATE = 0.08;

export interface Payslip {
  baseKobo: number;
  allowances: PayLineInput[];
  deductions: PayLineInput[];
  grossKobo: number;
  netKobo: number;
}

export function computePayslip(baseKobo: number, allowances: PayLineInput[], deductions: PayLineInput[]): Payslip {
  const add = allowances.reduce((s, a) => s + Math.max(0, a.amountKobo), 0);
  const less = deductions.reduce((s, d) => s + Math.max(0, d.amountKobo), 0);
  const grossKobo = Math.max(0, baseKobo) + add;
  return { baseKobo, allowances, deductions, grossKobo, netKobo: Math.max(0, grossKobo - less) };
}

// ---------------------------------------------------------------- Timetable

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;

export interface SlotLike {
  classId: string;
  day: number;
  periodId: string;
  teacherId: string | null;
}

/** Slots where one teacher is booked in two classes at the same time. */
export function teacherClashes<T extends SlotLike>(slots: T[]): [T, T][] {
  const seen = new Map<string, T>();
  const clashes: [T, T][] = [];
  for (const s of slots) {
    if (!s.teacherId) continue;
    const key = `${s.teacherId}|${s.day}|${s.periodId}`;
    const other = seen.get(key);
    if (other && other.classId !== s.classId) clashes.push([other, s]);
    else seen.set(key, s);
  }
  return clashes;
}

export function isClockTime(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

// ---------------------------------------------------------------- Points and badges

export const POINTS = { lesson: 10, cbt: 20, prep: 15, tutor: 2 } as const;
export type PointSource = keyof typeof POINTS;

export interface Badge {
  key: string;
  name: string;
  description: string;
}

export const BADGES: (Badge & { earned: (s: PointStats) => boolean })[] = [
  { key: 'first-steps', name: 'First steps', description: 'Earned your first points', earned: (s) => s.total > 0 },
  { key: 'bookworm', name: 'Bookworm', description: 'Finished 10 lessons', earned: (s) => s.lessons >= 10 },
  { key: 'test-taker', name: 'Test taker', description: 'Sat 5 CBT tests', earned: (s) => s.tests >= 5 },
  { key: 'drill-master', name: 'Drill master', description: 'Finished 10 exam practice sessions', earned: (s) => s.practice >= 10 },
  { key: 'week-streak', name: 'On a roll', description: 'Learned on 5 days in a row', earned: (s) => s.bestStreak >= 5 },
  { key: 'centurion', name: 'Centurion', description: 'Reached 1,000 points', earned: (s) => s.total >= 1000 },
];

export interface PointStats {
  total: number;
  lessons: number;
  tests: number;
  practice: number;
  /** Longest run of consecutive days with points. */
  bestStreak: number;
  /** Run of days ending today or yesterday. */
  currentStreak: number;
}

/** Levels every 250 points: 1 to 2 at 250, and so on. */
export function levelFor(total: number): { level: number; intoLevel: number; nextAt: number } {
  const level = Math.floor(total / 250) + 1;
  return { level, intoLevel: total % 250, nextAt: level * 250 };
}

export function pointStats(rows: { source: string; points: number; day: string }[], today: string): PointStats {
  const days = [...new Set(rows.map((r) => r.day))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const last = days[days.length - 1];
  const current = last && (last === today || addDays(last, 1) === today) ? run : 0;
  return {
    total: rows.reduce((s, r) => s + r.points, 0),
    lessons: rows.filter((r) => r.source === 'lesson').length,
    tests: rows.filter((r) => r.source === 'cbt').length,
    practice: rows.filter((r) => r.source === 'prep').length,
    bestStreak: best,
    currentStreak: current,
  };
}

export function earnedBadges(stats: PointStats): Badge[] {
  return BADGES.filter((b) => b.earned(stats)).map(({ key, name, description }) => ({ key, name, description }));
}

// ---------------------------------------------------------------- NDPA consent

/** Bump when the privacy notice changes, so families are asked again. */
export const PRIVACY_NOTICE_VERSION = '2026-12';

export const CONSENT_PURPOSES = {
  data_processing: 'The school keeps my child’s records (results, attendance, fees) on LearnPeak to run the school.',
  ai_features: 'My child may use the AI tutor and exam practice, which send questions (not names) to an AI service.',
  messages: 'The school may send me results, fee and attendance messages by SMS, WhatsApp and email.',
} as const;
export type ConsentPurpose = keyof typeof CONSENT_PURPOSES;
