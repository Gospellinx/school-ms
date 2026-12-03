import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { todayInLagos } from '../src/common/access';
import { DbService } from '../src/db/db.service';
import { platformAdmins, schools } from '../src/db/schema';
import { PaystackClient } from '../src/fees/paystack.client';

let app: INestApplication;
let http: ReturnType<typeof request>;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
type Json = Record<string, any>;
const ctx: Json = {};
const owner = () => auth(ctx.owner);

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  http = request(app.getHttpServer());

  const dbs = app.get(DbService);
  await dbs.db.insert(platformAdmins).values({ fullName: 'Ops Team', email: 'team@ops.test', passwordHash: await bcrypt.hash('password123', 4) });
  ctx.platform = (await http.post('/api/platform/auth/login').send({ email: 'team@ops.test', password: 'password123' }).expect(201)).body.token;

  // A partner brings the school in.
  ctx.partner = (
    await http.post('/api/platform/partners').set(auth(ctx.platform)).send({ fullName: 'Kemi Agent', email: 'kemi@partner.test', phone: '08030000000', commissionPct: 20 }).expect(201)
  ).body;

  const reg = await http
    .post('/api/auth/register-school')
    .send({ school: { name: 'Ops Academy', slug: 'ops-academy' }, owner: { fullName: 'Mrs Owner', email: 'owner@ops.test', password: 'password123' }, referralCode: ctx.partner.code })
    .expect(201);
  ctx.owner = reg.body.token;
  ctx.schoolId = reg.body.school.id;
  const sections = (await http.get('/api/sections').set(owner()).expect(200)).body;
  const session = (await http.post('/api/sessions').set(owner()).send({ name: '2026/2027' }).expect(201)).body;
  ctx.term = session.terms[0].id;
  await http.post(`/api/terms/${ctx.term}/make-current`).set(owner()).expect(201);
  ctx.ss1 = (await http.post('/api/classes').set(owner()).send({ sectionId: sections[3].id, name: 'SS 1', arm: 'A' }).expect(201)).body.id;
  ctx.ss2 = (await http.post('/api/classes').set(owner()).send({ sectionId: sections[3].id, name: 'SS 2', arm: 'A' }).expect(201)).body.id;
  ctx.mth = (await http.post('/api/subjects').set(owner()).send({ name: 'Mathematics', code: 'MTH' }).expect(201)).body.id;
  ctx.eng = (await http.post('/api/subjects').set(owner()).send({ name: 'English Language', code: 'ENG' }).expect(201)).body.id;
  ctx.teacherId = (await http.post('/api/staff').set(owner()).send({ fullName: 'Mr Bala', email: 'bala@ops.test', password: 'password123', role: 'teacher' }).expect(201)).body.id;
  ctx.admin = (await http.post('/api/staff').set(owner()).send({ fullName: 'Mrs Admin', email: 'admin@ops.test', password: 'password123', role: 'admin' }).expect(201)).body.id;
  for (const c of [ctx.ss1, ctx.ss2]) {
    await http.post(`/api/classes/${c}/subjects`).set(owner()).send({ subjectId: ctx.mth, teacherId: ctx.teacherId }).expect(201);
    await http.post(`/api/classes/${c}/subjects`).set(owner()).send({ subjectId: ctx.eng }).expect(201);
  }
  ctx.teacher = (await http.post('/api/auth/login').send({ schoolSlug: 'ops-academy', email: 'bala@ops.test', password: 'password123' }).expect(201)).body.token;
  const csv = 'admission_number,first_name,last_name,gender,parent_name,parent_phone\nOP/1,Ada,Obi,F,Ngozi Obi,08035552001\nOP/2,Bayo,Ade,M,Mr Ade,08035552002\n';
  await http.post('/api/students/import').set(owner()).send({ classId: ctx.ss1, csv }).expect(201);
  for (const s of (await http.get(`/api/students?classId=${ctx.ss1}`).set(owner()).expect(200)).body as Json[]) ctx[s.admissionNumber] = s.id;
  const pins = (await http.post(`/api/students/pins/class/${ctx.ss1}`).set(owner()).send({}).expect(201)).body;
  ctx.student = (
    await http.post('/api/student/auth/login').send({ schoolSlug: 'ops-academy', admissionNumber: 'OP/1', pin: pins.slips.find((s: Json) => s.admissionNumber === 'OP/1').pin }).expect(201)
  ).body.token;
  const code = (await http.post('/api/parent/auth/request-code').send({ schoolSlug: 'ops-academy', phone: '08035552001' }).expect(201)).body.devCode;
  ctx.parent = (await http.post('/api/parent/auth/verify').send({ schoolSlug: 'ops-academy', phone: '08035552001', code }).expect(201)).body.token;
});

afterAll(async () => {
  await app?.close();
});

describe('plans and billing', () => {
  it('starts a new school on a 30-day trial of everything, linked to its partner', async () => {
    const plan = (await http.get('/api/billing/plan').set(owner()).expect(200)).body;
    expect(plan).toMatchObject({ key: 'trial', status: 'trial', studentLimit: null });
    expect(plan.modules).toContain('ai');
    const days = (new Date(plan.trialEndsAt).getTime() - Date.now()) / 86400000;
    expect(days).toBeGreaterThan(29);
    const [school] = await app.get(DbService).db.select().from(schools).where(eq(schools.id, ctx.schoolId));
    expect(school.partnerId).toBe(ctx.partner.id);
  });

  it('publishes prices on the public pricing page', async () => {
    const plans = (await http.get('/api/public/plans').expect(200)).body;
    expect(plans.map((p: Json) => p.key)).toEqual(['free', 'standard', 'plus']);
    expect(plans[0]).toMatchObject({ priceKobo: 0, studentLimit: 50 });
  });

  it('lets the super admin change a price', async () => {
    await http.patch('/api/platform/plans/standard').set(auth(ctx.platform)).send({ priceKobo: 60000 }).expect(200);
    expect((await http.get('/api/public/plans').expect(200)).body.find((p: Json) => p.key === 'standard').priceKobo).toBe(60000);
    await http.patch('/api/platform/plans/standard').set(owner()).send({ priceKobo: 1 }).expect(403);
  });

  it('caps a school on the free plan at its student limit and blocks AI', async () => {
    await http.patch(`/api/platform/schools/${ctx.schoolId}/plan`).set(auth(ctx.platform)).send({ planKey: 'free' }).expect(200);
    await http.patch('/api/platform/plans/free').set(auth(ctx.platform)).send({ studentLimit: 3 }).expect(200);
    await http.post('/api/students').set(owner()).send({ admissionNumber: 'OP/3', firstName: 'Chi', lastName: 'Eze', classId: ctx.ss1 }).expect(201);
    const res = await http.post('/api/students').set(owner()).send({ admissionNumber: 'OP/4', firstName: 'Dayo', lastName: 'Ola', classId: ctx.ss1 }).expect(402);
    expect(res.body.message).toContain('allows 3 students');
    // Re-importing students who are already enrolled is not "adding" any.
    await http.post('/api/students/import').set(owner()).send({ classId: ctx.ss1, csv: 'admission_number,first_name,last_name\nOP/1,Ada,Obi\n' }).expect(201);
    const lesson = await http.post('/api/lessons').set(owner()).send({ subjectId: ctx.mth, title: 'Fractions', kind: 'note', body: 'Halves and quarters' }).expect(402);
    expect(lesson.body.message).toContain('plan');
    await http.patch('/api/platform/plans/free').set(auth(ctx.platform)).send({ studentLimit: 50 }).expect(200);
  });

  it('bills a term per student through Paystack and switches the plan on when paid', async () => {
    const paystack = app.get(PaystackClient);
    vi.spyOn(paystack, 'initialize').mockResolvedValue({ authorization_url: 'https://checkout.paystack.test/x', access_code: 'x', reference: 'r' });
    const overview = (await http.get('/api/billing').set(owner()).expect(200)).body;
    expect(overview.students).toBe(3);
    expect(overview.plans.find((p: Json) => p.key === 'standard').termKobo).toBe(180000);
    const out = (await http.post('/api/billing/checkout').set(owner()).send({ planKey: 'standard' }).expect(201)).body;
    expect(out.authorizationUrl).toContain('paystack');
    expect(out.bill).toMatchObject({ amountKobo: 180000, status: 'pending', commissionKobo: 36000 });
    vi.spyOn(paystack, 'verify').mockResolvedValue({ status: 'success', reference: out.bill.reference, amount: 180000, currency: 'NGN' });
    await http.get(`/api/billing/verify/${out.bill.reference}`).set(owner()).expect(200);
    const plan = (await http.get('/api/billing/plan').set(owner()).expect(200)).body;
    expect(plan).toMatchObject({ key: 'standard', status: 'active' });
    const partners = (await http.get('/api/platform/partners').set(auth(ctx.platform)).expect(200)).body;
    expect(partners[0]).toMatchObject({ schools: 1, commissionEarnedKobo: 36000 });
    // Back to the trial so the remaining features are on for the rest of the tests.
    await http.patch(`/api/platform/schools/${ctx.schoolId}/plan`).set(auth(ctx.platform)).send({ planKey: 'trial', trialEndsAt: null }).expect(200);
    vi.restoreAllMocks();
  });

  it('takes partner applications from the public page', async () => {
    const res = (await http.post('/api/public/partners').send({ fullName: 'Tobi Reseller', email: 'tobi@partner.test', phone: '08030000001' }).expect(201)).body;
    expect(res.code).toMatch(/^TOBIR/);
    await http.get(`/api/public/partners/${res.code}`).expect(404); // not active until approved
    expect((await http.get(`/api/public/partners/${ctx.partner.code}`).expect(200)).body.name).toBe('Kemi Agent');
  });
});

describe('shared question bank', () => {
  it('loads starter questions and lets a teacher copy them into the school', async () => {
    const loaded = (await http.post('/api/platform/bank-questions/starter').set(auth(ctx.platform)).expect(201)).body;
    expect(loaded.added).toBeGreaterThan(50);
    expect((await http.post('/api/platform/bank-questions/starter').set(auth(ctx.platform)).expect(201)).body.added).toBe(0);
    const maths = (await http.get('/api/question-bank?subject=Mathematics&exam=waec').set(auth(ctx.teacher)).expect(200)).body;
    expect(maths.length).toBeGreaterThan(2);
    const ids = maths.slice(0, 3).map((q: Json) => q.id);
    expect((await http.post('/api/question-bank/import').set(auth(ctx.teacher)).send({ subjectId: ctx.mth, ids }).expect(201)).body).toEqual({ imported: 3, skipped: 0 });
    expect((await http.post('/api/question-bank/import').set(auth(ctx.teacher)).send({ subjectId: ctx.mth, ids }).expect(201)).body).toEqual({ imported: 0, skipped: 3 });
  });
});

describe('result-checker scratch cards', () => {
  it('prints a batch, then a family checks a released result with admission number and PIN', async () => {
    const made = (await http.post('/api/result-pins').set(owner()).send({ termId: ctx.term, count: 3, usesPerPin: 2 }).expect(201)).body;
    expect(made.created).toBe(3);
    const cards = (await http.get(`/api/result-pins/batches/${encodeURIComponent(made.batch)}`).set(owner()).expect(200)).body;
    expect(cards[0].serial).toBe('LP-2627-1-000001');
    const pin = `${cards[0].pin.slice(0, 4)} ${cards[0].pin.slice(4, 8)}-${cards[0].pin.slice(8)}`;
    // Not released yet: the card is not used up.
    await http.post('/api/public/schools/ops-academy/result-check').send({ admissionNumber: 'op/1', pin }).expect(404);
    await http
      .put(`/api/terms/${ctx.term}/classes/${ctx.ss1}/subjects/${ctx.mth}/scores`)
      .set(owner())
      .send({ entries: [{ studentId: ctx['OP/1'], scores: { ca1: 15, ca2: 15, exam: 50 } }] })
      .expect(200);
    await http.post(`/api/terms/${ctx.term}/classes/${ctx.ss1}/publish`).set(owner()).send({}).expect(201);
    const first = (await http.post('/api/public/schools/ops-academy/result-check').send({ admissionNumber: 'op/1', pin }).expect(201)).body;
    expect(first.usesLeft).toBe(1);
    expect(first.report.student.admissionNumber).toBe('OP/1');
    const other = await http.post('/api/public/schools/ops-academy/result-check').send({ admissionNumber: 'OP/2', pin }).expect(403);
    expect(other.body.message).toContain('another student');
    await http.post('/api/public/schools/ops-academy/result-check').send({ admissionNumber: 'OP/1', pin }).expect(201);
    await http.post('/api/public/schools/ops-academy/result-check').send({ admissionNumber: 'OP/1', pin }).expect(403);
    await http.post('/api/public/schools/ops-academy/result-check').send({ admissionNumber: 'OP/1', pin: '000000000000' }).expect(400);
    const batches = (await http.get(`/api/result-pins?termId=${ctx.term}`).set(owner()).expect(200)).body;
    expect(batches[0]).toMatchObject({ total: 3, used: 1 });
  });
});

describe('timetable', () => {
  it('sets bell times, builds a week and refuses a teacher clash', async () => {
    const periods = (
      await http
        .put('/api/timetable/periods')
        .set(owner())
        .send({
          periods: [
            { label: 'Period 1', startsAt: '08:00', endsAt: '08:40' },
            { label: 'Break', startsAt: '08:40', endsAt: '09:00', isBreak: true },
            { label: 'Period 2', startsAt: '09:00', endsAt: '09:40' },
          ],
        })
        .expect(200)
    ).body;
    ctx.p1 = periods[0].id;
    const week = (await http.put(`/api/timetable/classes/${ctx.ss1}`).set(owner()).send({ slots: [{ day: 1, periodId: ctx.p1, subjectId: ctx.mth }, { day: 1, periodId: periods[2].id, subjectId: ctx.eng }] }).expect(200)).body;
    expect(week.slots.find((s: Json) => s.subject === 'Mathematics').teacher).toBe('Mr Bala');
    const clash = await http.put(`/api/timetable/classes/${ctx.ss2}`).set(owner()).send({ slots: [{ day: 1, periodId: ctx.p1, subjectId: ctx.mth }] }).expect(400);
    expect(clash.body.message).toBe('Mr Bala already teaches SS 1 A on Monday in Period 1.');
    await http.put(`/api/timetable/classes/${ctx.ss2}`).set(owner()).send({ slots: [{ day: 1, periodId: periods[1].id, subjectId: ctx.mth }] }).expect(400);
    await http.put(`/api/timetable/classes/${ctx.ss2}`).set(auth(ctx.teacher)).send({ slots: [] }).expect(403);
    expect((await http.get('/api/timetable/mine').set(auth(ctx.teacher)).expect(200)).body.slots).toHaveLength(1);
    expect((await http.get('/api/student/timetable').set(auth(ctx.student)).expect(200)).body.slots).toHaveLength(2);
    expect((await http.get(`/api/parent/children/${ctx['OP/1']}/timetable`).set(auth(ctx.parent)).expect(200)).body.slots).toHaveLength(2);
  });
});

describe('bookkeeping and payroll', () => {
  it('records expenses, runs payroll and shows a monthly profit view', async () => {
    const today = todayInLagos();
    await http.post('/api/finance/ledger').set(owner()).send({ kind: 'expense', category: 'Diesel and power', amountKobo: 50_000_00, occurredOn: today }).expect(201);
    await http.post('/api/finance/ledger').set(owner()).send({ kind: 'income', category: 'Uniforms and books', amountKobo: 20_000_00, occurredOn: today }).expect(201);
    await http.post('/api/finance/ledger').set(auth(ctx.teacher)).send({ kind: 'expense', category: 'X', amountKobo: 1, occurredOn: today }).expect(403);

    await http
      .put(`/api/payroll/staff/${ctx.teacherId}`)
      .set(owner())
      .send({ baseKobo: 100_000_00, allowances: [{ name: 'Housing', amountKobo: 20_000_00 }], deductions: [{ name: 'Pension', amountKobo: 9_600_00 }], accountNumber: '0123456789', bankName: 'GTBank' })
      .expect(200);
    const run = (await http.post('/api/payroll/runs').set(owner()).send({ month: today.slice(0, 7) }).expect(201)).body;
    expect(run).toMatchObject({ grossKobo: 120_000_00, netKobo: 110_400_00, status: 'draft' });
    await http.post('/api/payroll/runs').set(owner()).send({ month: today.slice(0, 7) }).expect(400);
    const adminToken = (await http.post('/api/auth/login').send({ schoolSlug: 'ops-academy', email: 'admin@ops.test', password: 'password123' }).expect(201)).body.token;
    await http.post(`/api/payroll/runs/${run.id}/approve`).set(auth(adminToken)).expect(403);
    expect((await http.get('/api/payroll/my-payslips').set(auth(ctx.teacher)).expect(200)).body).toHaveLength(0);
    await http.post(`/api/payroll/runs/${run.id}/approve`).set(owner()).expect(201);
    await http.post(`/api/payroll/runs/${run.id}/paid`).set(owner()).expect(201);
    const slips = (await http.get('/api/payroll/my-payslips').set(auth(ctx.teacher)).expect(200)).body;
    expect(slips[0]).toMatchObject({ netKobo: 110_400_00, status: 'paid' });

    const summary = (await http.get(`/api/finance/summary?year=${today.slice(0, 4)}`).set(owner()).expect(200)).body;
    const month = summary.months.find((m: Json) => m.month === today.slice(0, 7));
    expect(month).toMatchObject({ otherIncomeKobo: 20_000_00, expenseKobo: 50_000_00 + 110_400_00 });
    expect(summary.categories.find((c: Json) => c.category === 'Salaries').kobo).toBe(110_400_00);
  });
});

describe('recruitment and clock-in', () => {
  it('posts a job, takes an application with a CV from the careers page, and shortlists it', async () => {
    const job = (await http.post('/api/recruitment/openings').set(owner()).send({ title: 'Physics Teacher', description: 'Teach SS Physics and run the lab.' }).expect(201)).body;
    const page = (await http.get('/api/public/schools/ops-academy/jobs').expect(200)).body;
    expect(page.openings.map((o: Json) => o.title)).toEqual(['Physics Teacher']);
    const applied = (await http.post(`/api/public/schools/ops-academy/jobs/${job.id}/apply`).send({ fullName: 'Femi Lab', email: 'femi@cv.test', phone: '08030001111' }).expect(201)).body;
    await http
      .put(`/api/public/schools/ops-academy/jobs/applications/${applied.id}/cv?key=wrong&fileName=cv.pdf&mimeType=application/pdf`)
      .set('content-type', 'application/octet-stream')
      .send(Buffer.from('%PDF-1.4'))
      .expect(403);
    await http
      .put(`/api/public/schools/ops-academy/jobs/applications/${applied.id}/cv?key=${applied.key}&fileName=cv.pdf&mimeType=application/pdf`)
      .set('content-type', 'application/octet-stream')
      .send(Buffer.from('%PDF-1.4'))
      .expect(200);
    const apps = (await http.get(`/api/recruitment/openings/${job.id}/applications`).set(owner()).expect(200)).body;
    expect(apps[0]).toMatchObject({ fullName: 'Femi Lab', cvFileName: 'cv.pdf', status: 'new' });
    await http.patch(`/api/recruitment/applications/${applied.id}`).set(owner()).send({ status: 'shortlisted' }).expect(200);
    const cv = await http.get(`/api/recruitment/applications/${applied.id}/cv`).set(owner()).expect(200);
    expect(cv.headers['content-type']).toContain('application/pdf');
  });

  it('lets staff sign in and out once a day', async () => {
    const first = (await http.post('/api/clock/in').set(auth(ctx.teacher)).expect(201)).body;
    const again = (await http.post('/api/clock/in').set(auth(ctx.teacher)).expect(201)).body;
    expect(again.clockIn).toBe(first.clockIn);
    expect((await http.post('/api/clock/out').set(auth(ctx.teacher)).expect(201)).body.clockOut).toBeTruthy();
    const report = (await http.get('/api/clock/report').set(owner()).expect(200)).body;
    expect(report.entries).toHaveLength(1);
  });
});

describe('hostel, library and transport', () => {
  it('allocates beds within capacity and by gender', async () => {
    const house = (await http.post('/api/hostels').set(owner()).send({ name: 'Queen Amina House', gender: 'female' }).expect(201)).body;
    const room = (await http.post(`/api/hostels/${house.id}/rooms`).set(owner()).send({ name: 'Room 1', capacity: 1 }).expect(201)).body;
    await http.put('/api/hostels/allocations').set(owner()).send({ studentId: ctx['OP/1'], roomId: room.id, bed: 'A' }).expect(200);
    const boy = await http.put('/api/hostels/allocations').set(owner()).send({ studentId: ctx['OP/2'], roomId: room.id }).expect(400);
    expect(boy.body.message).toContain('female hostel');
    const list = (await http.get('/api/hostels').set(owner()).expect(200)).body;
    expect(list[0]).toMatchObject({ capacity: 1, occupied: 1 });
  });

  it('lends books, handles a student request and flags overdue loans', async () => {
    const book = (await http.post('/api/library/books').set(owner()).send({ title: 'Things Fall Apart', author: 'Chinua Achebe', copies: 1 }).expect(201)).body;
    const req = (await http.post('/api/student/library/requests').set(auth(ctx.student)).send({ bookId: book.id }).expect(201)).body;
    await http.post('/api/student/library/requests').set(auth(ctx.student)).send({ bookId: book.id }).expect(400);
    await http.patch(`/api/library/loans/${req.id}`).set(owner()).send({ action: 'lend', dueOn: '2026-01-01' }).expect(200);
    await http.post('/api/library/loans').set(owner()).send({ bookId: book.id, studentId: ctx['OP/2'], dueOn: '2027-01-01' }).expect(400);
    const overdue = (await http.get('/api/library/overdue').set(owner()).expect(200)).body;
    expect(overdue[0]).toMatchObject({ title: 'Things Fall Apart', admissionNumber: 'OP/1' });
    const mine = (await http.get('/api/student/library').set(auth(ctx.student)).expect(200)).body;
    expect(mine.loans[0].status).toBe('out');
  });

  it('puts a student on a bus route and shows the parent everything', async () => {
    const route = (await http.post('/api/transport/routes').set(owner()).send({ name: 'Gwarinpa', capacity: 14, stops: ['1st Avenue', '3rd Avenue'], pickupTime: '06:45', driverName: 'Mr Musa' }).expect(201)).body;
    await http.put('/api/transport/riders').set(owner()).send({ studentId: ctx['OP/1'], routeId: route.id, stop: '3rd Avenue' }).expect(200);
    const s = (await http.get(`/api/parent/children/${ctx['OP/1']}/services`).set(auth(ctx.parent)).expect(200)).body;
    expect(s.hostel).toMatchObject({ hostel: 'Queen Amina House', room: 'Room 1', bed: 'A' });
    expect(s.transport).toMatchObject({ route: 'Gwarinpa', stop: '3rd Avenue', pickupTime: '06:45' });
    expect(s.books[0].title).toBe('Things Fall Apart');
    await http.get(`/api/parent/children/${ctx['OP/2']}/services`).set(auth(ctx.parent)).expect(404);
  });
});

describe('lessons, points and badges', () => {
  it('awards points once per lesson and ranks the class', async () => {
    const video = (
      await http.post('/api/lessons').set(auth(ctx.teacher)).send({ subjectId: ctx.mth, title: 'Quadratic equations', kind: 'video', url: 'https://youtu.be/abcdefghijk', minutes: 12 }).expect(201)
    ).body;
    await http.post('/api/lessons').set(auth(ctx.teacher)).send({ subjectId: ctx.eng, title: 'Concord', kind: 'note', body: 'Subject and verb agree.' }).expect(400);
    await http.post('/api/lessons').set(auth(ctx.teacher)).send({ subjectId: ctx.mth, title: 'No link', kind: 'video' }).expect(400);
    const list = (await http.get('/api/student/learning/lessons').set(auth(ctx.student)).expect(200)).body;
    expect(list[0]).toMatchObject({ title: 'Quadratic equations', done: false, embedUrl: 'https://www.youtube-nocookie.com/embed/abcdefghijk' });
    expect((await http.post(`/api/student/learning/lessons/${video.id}/done`).set(auth(ctx.student)).expect(201)).body.awarded).toBe(10);
    expect((await http.post(`/api/student/learning/lessons/${video.id}/done`).set(auth(ctx.student)).expect(201)).body.awarded).toBe(0);
    const p = (await http.get('/api/student/learning/progress').set(auth(ctx.student)).expect(200)).body;
    expect(p.stats.total).toBe(10);
    expect(p.myRank).toBe(1);
    expect(p.badges.find((b: Json) => b.key === 'first-steps').earned).toBe(true);
    expect(p.leaderboard[1].name).toMatch(/^\w+ \w\.$/);
  });
});

describe('NDPA consent', () => {
  it('asks parents to agree, records their choices and handles a data request', async () => {
    const before = (await http.get('/api/parent/privacy').set(auth(ctx.parent)).expect(200)).body;
    expect(before.needed).toBe(true);
    await http.post('/api/parent/privacy/consent').set(auth(ctx.parent)).send({ data_processing: false, ai_features: true, messages: true }).expect(400);
    await http.post('/api/parent/privacy/consent').set(auth(ctx.parent)).send({ data_processing: true, ai_features: false, messages: true }).expect(201);
    const after = (await http.get('/api/parent/privacy').set(auth(ctx.parent)).expect(200)).body;
    expect(after.needed).toBe(false);
    expect(after.answers.ai_features.granted).toBe(false);

    const req = (await http.post('/api/parent/privacy/requests').set(auth(ctx.parent)).send({ kind: 'copy' }).expect(201)).body;
    const summary = (await http.get('/api/privacy/consents').set(owner()).expect(200)).body;
    expect(summary).toMatchObject({ parents: 2, counts: { data_processing: 1, ai_features: 0, messages: 1 } });
    const data = (await http.get(`/api/privacy/requests/${req.id}/export`).set(owner()).expect(200)).body;
    expect(data.children[0].admissionNumber).toBe('OP/1');
    await http.patch(`/api/privacy/requests/${req.id}`).set(owner()).send({ status: 'done', response: 'Sent by email.' }).expect(200);
    await http.patch(`/api/privacy/requests/${req.id}`).set(owner()).send({ status: 'done', response: 'Again.' }).expect(400);
    expect((await http.get('/api/public/schools/ops-academy/privacy').expect(200)).body.school.name).toBe('Ops Academy');
  });
});
