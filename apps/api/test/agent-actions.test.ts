import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DEFAULT_COMPONENTS } from '@school-ms/core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { componentFor, scoresFromTable, studentsFromTable } from '../src/agent/agent.actions';
import { readAgentFile } from '../src/agent/agent.files';
import { offlineIntent } from '../src/agent/agent.intents';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { todayInLagos } from '../src/common/access';
import { DbService } from '../src/db/db.service';
import { AiService } from '../src/prep/ai.service';
import { sql } from 'drizzle-orm';

let app: INestApplication;
let http: ReturnType<typeof request>;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
type Json = Record<string, any>;

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  await app?.close();
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env.SPEECH_PROVIDER = 'off';
  delete process.env.OPENAI_API_KEY;
  process.env.ANTHROPIC_API_KEY = '';
});

const upload = (token: string, fileName: string, body: Buffer | string, mimeType?: string) =>
  http
    .post(`/api/agent/files?fileName=${encodeURIComponent(fileName)}${mimeType ? `&mimeType=${encodeURIComponent(mimeType)}` : ''}`)
    .set(auth(token))
    .set('content-type', 'application/octet-stream')
    .send(Buffer.isBuffer(body) ? body : Buffer.from(body));

describe('reading files and requests without AI', () => {
  it('matches score headings people actually use to the score columns', () => {
    expect(componentFor('1st C.A (20)', DEFAULT_COMPONENTS)?.key).toBe('ca1');
    expect(componentFor('Second Test', DEFAULT_COMPONENTS)?.key).toBe('ca2');
    expect(componentFor('Examination', DEFAULT_COMPONENTS)?.key).toBe('exam');
    expect(componentFor('Total', DEFAULT_COMPONENTS)).toBeNull();
    expect(componentFor('Name', DEFAULT_COMPONENTS)).toBeNull();
  });

  it('reads a score sheet and a class list from spreadsheet rows', () => {
    const scores = scoresFromTable(
      [
        ['S/N', 'Name', 'CA 1', 'CA 2', 'Exam', 'Total'],
        ['1', 'OBI Ada', '15', '', '52', '67'],
        ['2', 'Ade Bayo', '12', '14', '', '26'],
      ],
      DEFAULT_COMPONENTS,
    );
    expect(scores?.rows).toEqual([
      { student: 'OBI Ada', admissionNumber: '', scores: [{ column: 'ca1', value: 15 }, { column: 'exam', value: 52 }] },
      { student: 'Ade Bayo', admissionNumber: '', scores: [{ column: 'ca1', value: 12 }, { column: 'ca2', value: 14 }] },
    ]);
    const list = studentsFromTable([
      ['Adm No', 'Name', 'Sex'],
      ['AG/9', 'OKAFOR Emeka John', 'M'],
    ]);
    expect(list?.rows[0]).toMatchObject({ admissionNumber: 'AG/9', lastName: 'OKAFOR', firstName: 'Emeka', otherNames: 'John', gender: 'male' });
  });

  it('reads an Excel class list', async () => {
    const read = await readAgentFile(readFileSync(path.join(__dirname, 'fixtures/class-list.xlsx')), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'spreadsheet');
    expect(read.table?.[0]).toEqual(['S/N', 'Admission No', 'Surname', 'First Name', 'Gender', 'Parent Name', 'Parent Phone']);
    expect(read.table?.[1]).toEqual(['1', 'AG/10', 'Eze', 'Chidi', 'M', 'Mrs Eze', '08035551010']);
  });

  it('understands the common requests in plain words', () => {
    const catalog = [{ label: 'SS 3 A', components: DEFAULT_COMPONENTS, subjects: ['Mathematics', 'English Language'], allSubjects: ['Mathematics', 'English Language'] }];
    const all = ['enter_scores', 'mark_attendance', 'record_payment', 'add_students'] as const;
    expect(offlineIntent('Record ₦50,000 cash for Ada Obi', [], [...all], catalog).drafts[0]).toEqual({
      type: 'record_payment',
      student: 'Ada Obi',
      amountNaira: 50000,
      method: 'cash',
      note: '',
    });
    expect(offlineIntent('Bayo Ade paid 25k by transfer', [], [...all], catalog).drafts[0]).toMatchObject({ student: 'Bayo Ade', amountNaira: 25000, method: 'bank_transfer' });
    expect(offlineIntent("Ada Obi's mum paid 50k by bank transfer today, teller 0098812", [], [...all], catalog).drafts[0]).toMatchObject({
      student: 'Ada Obi',
      amountNaira: 50000,
      method: 'bank_transfer',
      note: 'Teller 0098812',
    });
    expect(offlineIntent('Mark Ada Obi and Bayo Ade absent in SS 3 A', [], [...all], catalog).drafts[0]).toMatchObject({
      type: 'mark_attendance',
      className: 'SS 3 A',
      rows: [
        { student: 'Ada Obi', status: 'absent' },
        { student: 'Bayo Ade', status: 'absent' },
      ],
    });
    const file = { fileName: 'maths.csv', table: [['Name', 'Exam'], ['Ada Obi', '50']] };
    expect(offlineIntent('Enter these as SS 3 A maths scores', [file], [...all], catalog).drafts[0]).toMatchObject({ type: 'enter_scores', className: 'SS 3 A', subjectName: 'Mathematics' });
    expect(offlineIntent('Enter these scores', [file], [...all], [...catalog, { ...catalog[0], label: 'SS 2 A' }]).ask).toContain('Which class and subject');
    // A teacher cannot take payments, so this is just a question.
    expect(offlineIntent('Record ₦50,000 cash for Ada Obi', [], ['enter_scores', 'mark_attendance'], catalog).drafts).toEqual([]);
  });
});

describe('LearnPeak AI uploads, confirmed changes and voice notes', () => {
  const ctx: Record<string, string> = {};

  it('sets up a school with a teacher, two students with parents and a bill', async () => {
    const reg = await http
      .post('/api/auth/register-school')
      .send({ school: { name: 'Change Academy', slug: 'change-academy' }, owner: { fullName: 'Grace Owner', email: 'owner@change.test', password: 'password123' } })
      .expect(201);
    ctx.owner = reg.body.token;
    const owner = auth(ctx.owner);
    const sections = (await http.get('/api/sections').set(owner).expect(200)).body;
    const session = (await http.post('/api/sessions').set(owner).send({ name: '2026/2027' }).expect(201)).body;
    ctx.term = session.terms[0].id;
    await http.post(`/api/terms/${ctx.term}/make-current`).set(owner).expect(201);
    ctx.class = (await http.post('/api/classes').set(owner).send({ sectionId: sections[3].id, name: 'SS 3', arm: 'A' }).expect(201)).body.id;
    ctx.jss = (await http.post('/api/classes').set(owner).send({ sectionId: sections[2].id, name: 'JSS 1', arm: 'A' }).expect(201)).body.id;
    ctx.mth = (await http.post('/api/subjects').set(owner).send({ name: 'Mathematics', code: 'MTH' }).expect(201)).body.id;
    ctx.eng = (await http.post('/api/subjects').set(owner).send({ name: 'English Language', code: 'ENG' }).expect(201)).body.id;
    ctx.teacherId = (
      await http.post('/api/staff').set(owner).send({ fullName: 'Tunde Teach', email: 'teach@change.test', password: 'password123', role: 'teacher' }).expect(201)
    ).body.id;
    await http.post(`/api/classes/${ctx.class}/subjects`).set(owner).send({ subjectId: ctx.mth, teacherId: ctx.teacherId }).expect(201);
    await http.post(`/api/classes/${ctx.class}/subjects`).set(owner).send({ subjectId: ctx.eng }).expect(201);
    ctx.teacher = (await http.post('/api/auth/login').send({ schoolSlug: 'change-academy', email: 'teach@change.test', password: 'password123' }).expect(201)).body.token;
    const csv = 'admission_number,first_name,last_name,gender,parent_name,parent_phone\nCA/1,Ada,Obi,F,Ngozi Obi,08035552001\nCA/2,Bayo,Ade,M,Mr Ade,08035552002\n';
    await http.post('/api/students/import').set(owner).send({ classId: ctx.class, csv }).expect(201);
    const roster = (await http.get(`/api/students?classId=${ctx.class}`).set(owner).expect(200)).body as Json[];
    ctx.ada = roster.find((s) => s.admissionNumber === 'CA/1')!.id;
    ctx.bayo = roster.find((s) => s.admissionNumber === 'CA/2')!.id;
    await http.post('/api/fees/items').set(owner).send({ termId: ctx.term, name: 'Tuition', amountKobo: 120_000_00 }).expect(201);
    await http.post(`/api/terms/${ctx.term}/invoices/generate`).set(owner).send({}).expect(201);
    const code = (await http.post('/api/parent/auth/request-code').send({ schoolSlug: 'change-academy', phone: '08035552001' }).expect(201)).body.devCode;
    ctx.parent = (await http.post('/api/parent/auth/verify').send({ schoolSlug: 'change-academy', phone: '08035552001', code }).expect(201)).body.token;
  });

  it('tells each portal what it can do with files, voice and changes', async () => {
    const t = (await http.get('/api/agent').set(auth(ctx.teacher)).expect(200)).body;
    expect(t.canChange).toEqual(['enter_scores', 'mark_attendance']);
    expect(t.voice).toEqual({ transcribe: 'browser', speak: 'browser' });
    expect(t.files.maxBytes).toBe(10 * 1024 * 1024);
    const p = (await http.get('/api/agent').set(auth(ctx.parent)).expect(200)).body;
    expect(p.canChange).toEqual([]);
  });

  it('enters scores from a spreadsheet only after the teacher confirms, keeping other columns', async () => {
    const teacher = auth(ctx.teacher);
    await http
      .put(`/api/terms/${ctx.term}/classes/${ctx.class}/subjects/${ctx.mth}/scores`)
      .set(teacher)
      .send({ entries: [{ studentId: ctx.ada, scores: { ca1: 18 } }] })
      .expect(200);

    const file = (await upload(ctx.teacher, 'maths exam.csv', 'Name,Examination,Total\nOBI Ada,52,70\nAde Bayo,41,41\nNobody Here,30,30\n').expect(201)).body;
    expect(file).toMatchObject({ kind: 'spreadsheet', summary: 'Spreadsheet · 3 rows · Name, Examination, Total', readable: true });

    const r = (await http.post('/api/agent/chat').set(teacher).send({ message: 'Enter these as SS 3 A maths scores', fileIds: [file.id] }).expect(201)).body;
    expect(r.source).toBe('offline');
    expect(r.proposals).toHaveLength(1);
    const card = r.proposals[0];
    expect(card).toMatchObject({ type: 'enter_scores', status: 'proposed', count: 2, confirmLabel: 'Save scores for 2 students' });
    expect(card.title).toContain('Mathematics scores for SS 3 A');
    expect(card.lines).toContain('Obi Ada: Exam 52');
    expect(card.warnings.join(' ')).toContain('Nobody Here');

    // Nothing saved yet.
    let sheet = (await http.get(`/api/terms/${ctx.term}/classes/${ctx.class}/subjects/${ctx.mth}/scores`).set(teacher).expect(200)).body;
    expect(sheet.rows.find((x: Json) => x.studentId === ctx.ada).scores).toEqual({ ca1: 18 });

    const done = (await http.post(`/api/agent/actions/${card.id}/confirm`).set(teacher).expect(201)).body;
    expect(done).toMatchObject({ status: 'done', outcome: 'Saved scores for 2 students.' });
    expect(done.href).toContain('/teacher/scores?class=');
    sheet = (await http.get(`/api/terms/${ctx.term}/classes/${ctx.class}/subjects/${ctx.mth}/scores`).set(teacher).expect(200)).body;
    expect(sheet.rows.find((x: Json) => x.studentId === ctx.ada).scores).toEqual({ ca1: 18, exam: 52 });

    // A second tap does nothing more.
    expect((await http.post(`/api/agent/actions/${card.id}/confirm`).set(teacher).expect(201)).body.status).toBe('done');
  });

  it('keeps teachers to their own subjects and to scores and registers', async () => {
    const teacher = auth(ctx.teacher);
    const file = (await upload(ctx.teacher, 'eng.csv', 'Name,Exam\nAda Obi,40\n').expect(201)).body;
    const r = (await http.post('/api/agent/chat').set(teacher).send({ message: 'Enter these as SS 3 A English scores', fileIds: [file.id] }).expect(201)).body;
    expect(r.proposals).toEqual([]);
    expect(r.reply).toMatch(/does not take|not the teacher|do not teach/i);
    const pay = (await http.post('/api/agent/chat').set(teacher).send({ message: 'Record ₦50,000 cash for Ada Obi' }).expect(201)).body;
    expect(pay.proposals ?? []).toEqual([]);
  });

  it('marks the register, texting parents of absent students, once confirmed', async () => {
    const teacher = auth(ctx.teacher);
    const r = (await http.post('/api/agent/chat').set(teacher).send({ message: 'Mark Ada Obi absent today' }).expect(201)).body;
    const card = r.proposals[0];
    expect(card).toMatchObject({ type: 'mark_attendance', lines: ['Obi Ada: absent'] });
    expect(card.title).toBe('Mark the SS 3 A register for today');
    expect(card.warnings[0]).toContain('Parents of 1 absent student will get a text');
    const done = (await http.post(`/api/agent/actions/${card.id}/confirm`).set(teacher).expect(201)).body;
    expect(done.outcome).toBe('Register saved for 1 student; 1 parent texted.');
    const reg = (await http.get(`/api/classes/${ctx.class}/attendance/${todayInLagos()}`).set(teacher).expect(200)).body;
    expect(JSON.stringify(reg)).toContain('absent');
  });

  it('records a payment for leadership, and a cancelled one changes nothing', async () => {
    const owner = auth(ctx.owner);
    const r = (await http.post('/api/agent/chat').set(owner).send({ message: 'Record a payment of ₦50,000 cash for Ada Obi' }).expect(201)).body;
    const card = r.proposals[0];
    expect(card.lines[2]).toContain('balance goes from ₦120,000 to ₦70,000');
    // Only the person it was proposed to can confirm it.
    await http.post(`/api/agent/actions/${card.id}/confirm`).set(auth(ctx.teacher)).expect(404);
    const done = (await http.post(`/api/agent/actions/${card.id}/confirm`).set(owner).expect(201)).body;
    expect(done.outcome).toBe('Payment recorded. Balance now ₦70,000.');

    const again = (await http.post('/api/agent/chat').set(owner).send({ message: 'Bayo Ade paid 10k by POS' }).expect(201)).body.proposals[0];
    expect((await http.post(`/api/agent/actions/${again.id}/cancel`).set(owner).expect(201)).body.status).toBe('cancelled');
    expect((await http.post(`/api/agent/actions/${again.id}/confirm`).set(owner).expect(201)).body.status).toBe('cancelled');

    const tooMuch = (await http.post('/api/agent/chat').set(owner).send({ message: 'Record ₦500,000 cash for Ada Obi' }).expect(201)).body;
    expect(tooMuch.proposals).toEqual([]);
    expect(tooMuch.reply).toContain('more than the balance of ₦70,000');
  });

  it('adds students from an Excel class list and links their parents', async () => {
    const owner = auth(ctx.owner);
    const file = (await upload(ctx.owner, 'class-list.xlsx', readFileSync(path.join(__dirname, 'fixtures/class-list.xlsx'))).expect(201)).body;
    const r = (await http.post('/api/agent/chat').set(owner).send({ message: 'Add these students to JSS 1 A', fileIds: [file.id] }).expect(201)).body;
    const card = r.proposals[0];
    expect(card).toMatchObject({ type: 'add_students', title: 'Add 2 students to JSS 1 A', confirmLabel: 'Add 2 students' });
    const done = (await http.post(`/api/agent/actions/${card.id}/confirm`).set(owner).expect(201)).body;
    expect(done.outcome).toBe('Added 2 students and linked 1 parent.');
    const roster = (await http.get(`/api/students?classId=${ctx.jss}`).set(owner).expect(200)).body as Json[];
    expect(roster.map((s) => s.admissionNumber).sort()).toEqual(['AG/10', 'AG/11']);
  });

  it('keeps a change log: everything for leadership, their own for a teacher', async () => {
    const all = (await http.get('/api/agent/actions').set(auth(ctx.owner)).expect(200)).body as Json[];
    expect(all.length).toBeGreaterThanOrEqual(5);
    expect(all.find((a) => a.type === 'enter_scores' && a.status === 'done')).toMatchObject({ by: 'Tunde Teach', status: 'done', source: 'offline' });
    const mine = (await http.get('/api/agent/actions').set(auth(ctx.teacher)).expect(200)).body as Json[];
    expect(mine.every((a) => a.by === 'Tunde Teach')).toBe(true);
    await http.get('/api/agent/actions').set(auth(ctx.parent)).expect(403);
  });

  it('lets a parent share a file that only they and leadership can open', async () => {
    const f = (await upload(ctx.parent, 'note.txt', 'Ada will be away on Friday for a family wedding.').expect(201)).body;
    expect(f.kind).toBe('text');
    const r = (await http.post('/api/agent/chat').set(auth(ctx.parent)).send({ message: 'Can you read this?', fileIds: [f.id] }).expect(201)).body;
    expect(r.reply).toContain('note.txt');
    await http.get(`/api/agent/files/${f.id}`).set(auth(ctx.parent)).expect(200);
    await http.get(`/api/agent/files/${f.id}`).set(auth(ctx.teacher)).expect(404);
    await http.get(`/api/agent/files/${f.id}`).set(auth(ctx.owner)).expect(200);
    // Another person cannot attach it to their own question.
    await http.post('/api/agent/chat').set(auth(ctx.teacher)).send({ message: 'Read this', fileIds: [f.id] }).expect(404);
    await upload(ctx.parent, 'virus.exe', 'MZ').expect(415);
  });

  it('sends the file to Claude and turns its changes into cards when AI is on', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const ai = app.get(AiService);
    const spy = vi.spyOn(ai, 'json').mockResolvedValue({
      reply: 'I read the photo and prepared the CA 2 scores. Please check the card and confirm.',
      actions: [],
      followUps: [],
      changes: [
        {
          type: 'enter_scores',
          className: 'SS 3 A',
          subjectName: 'Mathematics',
          rows: [{ student: 'Bayo Ade', admissionNumber: '', scores: [{ column: 'ca2', value: 17 }] }],
        },
      ],
    } as never);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    const f = (await upload(ctx.teacher, 'sheet.png', png, 'image/png').expect(201)).body;
    const r = (await http.post('/api/agent/chat').set(auth(ctx.teacher)).send({ message: 'Enter the CA 2 scores from this photo', fileIds: [f.id] }).expect(201)).body;
    expect(r.source).toBe('ai');
    expect(r.proposals[0]).toMatchObject({ type: 'enter_scores', lines: ['Ade Bayo: 2nd CA 17'], status: 'proposed' });
    const req = spy.mock.calls[0][0] as Json;
    expect(req.system).toContain('CLASSES you can change');
    expect(req.system).toContain('SS 3 A: subjects Mathematics;');
    const content = req.messages[req.messages.length - 1].content as Json[];
    expect(content.map((b) => b.type)).toEqual(['text', 'text', 'image']);
    expect(req.schema.properties.changes.items.anyOf).toHaveLength(2);
  });

  it('transcribes voice notes when a speech key is set, and says so plainly when not', async () => {
    const parent = auth(ctx.parent);
    const send = () =>
      http.post('/api/agent/voice?mimeType=audio/webm;codecs=opus').set(parent).set('content-type', 'application/octet-stream').send(Buffer.from('fake-audio'));
    const off = await send().expect(503);
    expect(off.body.message).toContain('Voice notes are not switched on yet');

    process.env.SPEECH_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'sk-test';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ text: ' How much do I owe in fees? ' }), { status: 200 }));
    const v = (await send().expect(201)).body;
    expect(v.text).toBe('How much do I owe in fees?');
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect((init.body as FormData).get('model')).toBe('gpt-4o-mini-transcribe');
    expect(String((init.body as FormData).get('prompt'))).toContain('Change Academy');
    expect((await http.get('/api/agent').set(parent).expect(200)).body.voice).toEqual({ transcribe: 'server', speak: 'server' });

    // The voice note is kept with its transcript.
    const dbs = app.get(DbService);
    const rows = await dbs.db.execute(sql`select kind, text from agent_files where id = ${v.fileId}`);
    expect(rows.rows[0]).toEqual({ kind: 'audio', text: 'How much do I owe in fees?' });

    fetchSpy.mockResolvedValue(new Response(Buffer.from('ID3-mp3'), { status: 200 }));
    const audio = await http.post('/api/agent/speak').set(parent).send({ text: 'You owe **₦70,000**.' }).expect(201);
    expect(audio.headers['content-type']).toBe('audio/mpeg');
    const body = JSON.parse(String((fetchSpy.mock.calls[1] as [string, RequestInit])[1].body));
    expect(body.input).toBe('You owe 70,000 naira.');
  });
});
