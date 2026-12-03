import { describe, expect, it } from 'vitest';
import {
  cleanPin,
  computePayslip,
  earnedBadges,
  effectivePlan,
  formatPin,
  levelFor,
  nextTermEnd,
  partnerCommissionKobo,
  pointStats,
  scratchSerial,
  teacherClashes,
  termBillKobo,
} from './operations';

const plans = [
  { key: 'free', modules: ['core'], studentLimit: 50 },
  { key: 'standard', modules: ['core', 'fees'], studentLimit: null },
];
const now = new Date('2026-12-03T10:00:00Z');

describe('plans', () => {
  it('gives a running trial every module and no student limit', () => {
    const p = effectivePlan({ planKey: 'trial', trialEndsAt: new Date('2026-12-20'), paidUntil: null }, plans, '2026-12-03', now);
    expect(p.status).toBe('trial');
    expect(p.modules).toContain('ai');
    expect(p.studentLimit).toBeNull();
  });
  it('treats a trial with no end as a complimentary account', () => {
    expect(effectivePlan({ planKey: 'trial', trialEndsAt: null, paidUntil: null }, plans, '2026-12-03', now).status).toBe('trial');
  });
  it('falls back to free when the trial ends', () => {
    const p = effectivePlan({ planKey: 'trial', trialEndsAt: new Date('2026-11-01'), paidUntil: null }, plans, '2026-12-03', now);
    expect(p).toMatchObject({ key: 'free', status: 'lapsed', studentLimit: 50 });
  });
  it('keeps a paid plan through a grace period, then lapses', () => {
    const s = { planKey: 'standard', trialEndsAt: null, paidUntil: '2026-12-01' };
    expect(effectivePlan(s, plans, '2026-11-30', now).status).toBe('active');
    expect(effectivePlan(s, plans, '2026-12-10', now).status).toBe('grace');
    expect(effectivePlan(s, plans, '2026-12-20', now).key).toBe('free');
  });
  it('bills per student and pays partners only in the first year', () => {
    expect(termBillKobo(50000, 120)).toBe(6_000_000);
    expect(termBillKobo(50000, 0)).toBe(50000);
    expect(partnerCommissionKobo(6_000_000, 30, new Date('2026-01-01'), new Date('2026-12-01'))).toBe(1_800_000);
    expect(partnerCommissionKobo(6_000_000, 30, new Date('2025-01-01'), new Date('2026-12-01'))).toBe(0);
  });
  it('finds the next term end', () => {
    expect(nextTermEnd('2026-12-03')).toBe('2026-12-20');
    expect(nextTermEnd('2026-12-21')).toBe('2027-04-10');
    expect(nextTermEnd('2027-05-01')).toBe('2027-07-31');
  });
});

describe('scratch cards', () => {
  it('makes readable serials and PINs', () => {
    expect(scratchSerial('2026/2027', 1, 42)).toBe('LP-2627-1-000042');
    expect(formatPin('123456789012')).toBe('1234 5678 9012');
    expect(cleanPin('1234-5678 9012')).toBe('123456789012');
  });
});

describe('payroll', () => {
  it('adds allowances and takes off deductions', () => {
    const p = computePayslip(10_000_000, [{ name: 'Housing', amountKobo: 2_000_000 }], [{ name: 'Pension', amountKobo: 960_000 }]);
    expect(p.grossKobo).toBe(12_000_000);
    expect(p.netKobo).toBe(11_040_000);
  });
});

describe('timetable', () => {
  it('finds a teacher booked in two classes at once', () => {
    const clashes = teacherClashes([
      { classId: 'a', day: 1, periodId: 'p1', teacherId: 't' },
      { classId: 'b', day: 1, periodId: 'p1', teacherId: 't' },
      { classId: 'b', day: 2, periodId: 'p1', teacherId: 't' },
    ]);
    expect(clashes).toHaveLength(1);
  });
});

describe('points and badges', () => {
  it('counts streaks and awards badges', () => {
    const rows = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'].map((day) => ({ source: 'lesson', points: 10, day }));
    const s = pointStats(rows, '2026-12-03');
    expect(s).toMatchObject({ total: 50, lessons: 5, bestStreak: 5, currentStreak: 5 });
    expect(earnedBadges(s).map((b) => b.key)).toEqual(['first-steps', 'week-streak']);
    expect(levelFor(260)).toEqual({ level: 2, intoLevel: 10, nextAt: 500 });
  });
});
