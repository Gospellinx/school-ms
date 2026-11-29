import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { offlineReply } from '../src/agent/agent.offline';
import { topicsFor } from '../src/agent/agent.pages';
import { AppModule } from '../src/app.module';
import { todayInLagos } from '../src/common/access';
import { DbService } from '../src/db/db.service';
import { platformAdmins } from '../src/db/schema';

let app: INestApplication;
let http: ReturnType<typeof request>;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
type Json = Record<string, any>;

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  await app?.close();
});

describe('topic matching', () => {
  it('finds what a question is about, limited to what the portal has', () => {
    const all = ['today', 'fees', 'attendance', 'forecast', 'scores', 'results'] as const;
    expect(topicsFor('Who owes the most fees?', [...all])).toEqual(['fees']);
    expect(topicsFor('Which classes have not marked the register?', [...all])).toEqual(['attendance']);
    expect(topicsFor('Who is at risk in WAEC?', [...all])).toEqual(['forecast']);
    expect(topicsFor('Give me today’s summary', [...all])).toEqual(['today']);
    expect(topicsFor('How much do I owe in fees?', ['today', 'results'])).toEqual([]);
  });

  it('answers from the figures without AI, and says so when it has none', () => {
    const facts = {
      portal: 'parent' as const,
      name: 'Mrs Obi',
      firstName: 'Mrs',
      schoolName: 'X',
      today: '2026-11-28',
      sections: { fees: ['Ada: ₦5,000.00 left to pay this term.'], today: ['Children: Ada.'] },
      highlights: [],
    };
    const r = offlineReply(facts, 'how much fees do I owe?');
    expect(r.reply).toContain('₦5,000.00 left to pay');
    expect(r.actions[0]).toEqual({ label: 'Fees & Payments', href: '/parent/fees' });
    expect(r.source).toBe('offline');
    const none = offlineReply(facts, 'is she ready for WAEC?');
    expect(none.reply).toContain('Exam Forecast has the details');
  });
});

describe('LearnPeak AI assistant in every portal', () => {
  const ctx: Record<string, string> = {};

  it('sets up a school with a teacher, a student with a parent, a bill and a register', async () => {
    const reg = await http
      .post('/api/auth/register-school')
      .send({ school: { name: 'Agent Academy', slug: 'agent-academy' }, owner: { fullName: 'Grace Owner', email: 'owner@agent.test', password: 'password123' } })
      .expect(201);
    ctx.owner = reg.body.token;
    const owner = auth(ctx.owner);
    const sections = (await http.get('/api/sections').set(owner).expect(200)).body;
    const session = (await http.post('/api/sessions').set(owner).send({ name: '2026/2027' }).expect(201)).body;
    ctx.term = session.terms[0].id;
    await http.post(`/api/terms/${ctx.term}/make-current`).set(owner).expect(201);
    ctx.class = (await http.post('/api/classes').set(owner).send({ sectionId: sections[3].id, name: 'SS 3', arm: 'A' }).expect(201)).body.id;
    ctx.mth = (await http.post('/api/subjects').set(owner).send({ name: 'Mathematics', code: 'MTH' }).expect(201)).body.id;
    ctx.teacherId = (
      await http.post('/api/staff').set(owner).send({ fullName: 'Tunde Teach', email: 'teach@agent.test', password: 'password123', role: 'teacher' }).expect(201)
    ).body.id;
    await http.post(`/api/classes/${ctx.class}/subjects`).set(owner).send({ subjectId: ctx.mth, teacherId: ctx.teacherId }).expect(201);
    ctx.teacher = (await http.post('/api/auth/login').send({ schoolSlug: 'agent-academy', email: 'teach@agent.test', password: 'password123' }).expect(201)).body.token;
    const csv = 'admission_number,first_name,last_name,gender,parent_name,parent_phone\nAG/1,Ada,Obi,F,Ngozi Obi,08035551001\nAG/2,Bayo,Ade,M,Mr Ade,08035551002\n';
    await http.post('/api/students/import').set(owner).send({ classId: ctx.class, csv }).expect(201);
    const roster = (await http.get(`/api/students?classId=${ctx.class}`).set(owner).expect(200)).body;
    ctx.ada = roster.find((s: { admissionNumber: string }) => s.admissionNumber === 'AG/1').id;

    await http.post('/api/fees/items').set(owner).send({ termId: ctx.term, name: 'Tuition', amountKobo: 120_000_00 }).expect(201);
    await http.post(`/api/terms/${ctx.term}/invoices/generate`).set(owner).send({}).expect(201);
    await http
      .put(`/api/classes/${ctx.class}/attendance/${todayInLagos()}`)
      .set(auth(ctx.teacher))
      .send({ entries: [{ studentId: ctx.ada, status: 'absent' }], notifyGuardians: false })
      .expect(200);

    const code = (await http.post('/api/parent/auth/request-code').send({ schoolSlug: 'agent-academy', phone: '08035551001' }).expect(201)).body.devCode;
    ctx.parent = (await http.post('/api/parent/auth/verify').send({ schoolSlug: 'agent-academy', phone: '08035551001', code }).expect(201)).body.token;
    const pins = (await http.post(`/api/students/pins/class/${ctx.class}`).set(owner).send({}).expect(201)).body;
    const adaPin = pins.slips.find((s: { admissionNumber: string }) => s.admissionNumber === 'AG/1').pin;
    ctx.student = (await http.post('/api/student/auth/login').send({ schoolSlug: 'agent-academy', admissionNumber: 'AG/1', pin: adaPin }).expect(201)).body.token;

    const dbs = app.get(DbService);
    await dbs.db.insert(platformAdmins).values({ fullName: 'Linx Team', email: 'team@agent.test', passwordHash: await bcrypt.hash('password123', 4) });
    ctx.platform = (await http.post('/api/platform/auth/login').send({ email: 'team@agent.test', password: 'password123' }).expect(201)).body.token;
  });

  it('greets each user by name, in practice mode while there is no AI key', async () => {
    const home = async (token: string) => (await http.get('/api/agent').set(auth(token)).expect(200)).body as Json;
    expect(await home(ctx.owner)).toMatchObject({ portal: 'admin', firstName: 'Grace', schoolName: 'Agent Academy', mode: 'practice' });
    expect(await home(ctx.teacher)).toMatchObject({ portal: 'teacher', firstName: 'Tunde' });
    expect(await home(ctx.parent)).toMatchObject({ portal: 'parent', firstName: 'Ngozi' });
    expect(await home(ctx.student)).toMatchObject({ portal: 'student', firstName: 'Ada' });
    const team = await home(ctx.platform);
    expect(team).toMatchObject({ portal: 'super-admin', firstName: 'Linx', schoolName: null });
    expect(team.suggestions.length).toBeGreaterThan(0);
  });

  it('answers leadership about fees from the real bills, with a link to act', async () => {
    const r = (await http.post('/api/agent/chat').set(auth(ctx.owner)).send({ message: 'Who owes the most fees?' }).expect(201)).body;
    expect(r.source).toBe('offline');
    expect(r.reply).toContain('₦240,000 outstanding');
    expect(r.reply).toContain('Ada Obi');
    expect(r.actions.map((a: Json) => a.href)).toContain('/admin/fees');
  });

  it('keeps a teacher to their classes and has no fee figures for them', async () => {
    const r = (await http.post('/api/agent/chat').set(auth(ctx.teacher)).send({ message: 'Who was absent today?' }).expect(201)).body;
    expect(r.reply).toContain('1 absent');
    expect(r.actions.map((a: Json) => a.href)).toContain('/teacher/attendance');
    const fees = (await http.post('/api/agent/chat').set(auth(ctx.teacher)).send({ message: 'Who owes fees?' }).expect(201)).body;
    expect(fees.reply).not.toContain('₦');
  });

  it('tells a parent about their own child only', async () => {
    const r = (await http.post('/api/agent/chat').set(auth(ctx.parent)).send({ message: 'How much do I owe in fees?' }).expect(201)).body;
    expect(r.reply).toContain('Ada: ₦120,000 left to pay this term');
    expect(r.reply).not.toContain('Bayo');
    const att = (await http.post('/api/agent/chat').set(auth(ctx.parent)).send({ message: 'Is Ada coming to school?', history: [{ role: 'user', text: 'hi' }] }).expect(201)).body;
    expect(att.reply).toContain('1 absent');
  });

  it('screens student messages like the tutor does and flags them for the school', async () => {
    const r = (await http.post('/api/agent/chat').set(auth(ctx.student)).send({ message: 'My number is 08031234567, call me' }).expect(201)).body;
    expect(r.source).toBe('safety');
    expect(r.reply).toContain('Please do not share phone numbers');
    const tests = (await http.post('/api/agent/chat').set(auth(ctx.student)).send({ message: 'Do I have any CBT tests?' }).expect(201)).body;
    expect(tests.reply).toContain('No CBT tests open for you right now');
  });

  it('gives the platform team counts across schools', async () => {
    const r = (await http.post('/api/agent/chat').set(auth(ctx.platform)).send({ message: 'Give me a platform summary' }).expect(201)).body;
    expect(r.reply).toMatch(/\d+ schools? on LearnPeak/);
    await http.post('/api/agent/chat').set(auth(ctx.platform)).send({ message: '' }).expect(400);
  });
});
