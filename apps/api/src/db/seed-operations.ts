/**
 * Demo data for school operations: the shared question bank, scratch cards, a timetable, books
 * and payroll, a job opening, a hostel, the library, a bus route, lessons with points, and
 * parent consent. Goes through the real API, like the rest of the seed.
 */
import { DbService } from './db.service';
import { loadStarterQuestions } from '../billing/question-bank.controller';

type Json = Record<string, any>;
type Call = <T = any>(token: string | null, method: string, path: string, body?: unknown) => Promise<T>;
interface DemoClass { id: string; roster: { id: string; admission: string; gender: string; firstName: string }[] }

export interface OperationsSeedContext {
  call: Call;
  dbs: DbService;
  owner: string;
  teacher: string;
  staffIds: Record<string, string>;
  subjectIds: Record<string, string>;
  classes: Record<string, DemoClass>;
  lastTermId: string;
  currentTermId: string;
  today: string;
  chiamakaToken: string;
  parentToken: string | null;
}

const daysAgo = (today: string, n: number) => new Date(new Date(`${today}T12:00:00Z`).getTime() - n * 86400000).toISOString().slice(0, 10);

export async function seedOperations(c: OperationsSeedContext) {
  const { call, owner, today } = c;

  // ---- shared bank, and a few questions copied into the school
  await loadStarterQuestions(c.dbs.db);
  const bio: Json[] = await call(owner, 'GET', 'question-bank?subject=Biology&limit=5');
  if (bio.length) await call(owner, 'POST', 'question-bank/import', { subjectId: c.subjectIds.BIO, ids: bio.map((q) => q.id) });

  // ---- scratch cards: last term's results are published, so these PINs work on /s/gcis-demo/results
  await call(owner, 'POST', 'result-pins', { termId: c.lastTermId, count: 20, usesPerPin: 5 });
  await call(owner, 'POST', 'result-pins', { termId: c.currentTermId, count: 40, usesPerPin: 5 });

  // ---- timetable: bell times and SS 2's week
  const bell = await call<{ id: string; isBreak: boolean }[]>(owner, 'PUT', 'timetable/periods', {
    periods: [
      { label: 'Period 1', startsAt: '08:00', endsAt: '08:40' },
      { label: 'Period 2', startsAt: '08:40', endsAt: '09:20' },
      { label: 'Period 3', startsAt: '09:20', endsAt: '10:00' },
      { label: 'Short break', startsAt: '10:00', endsAt: '10:20', isBreak: true },
      { label: 'Period 4', startsAt: '10:20', endsAt: '11:00' },
      { label: 'Period 5', startsAt: '11:00', endsAt: '11:40' },
      { label: 'Long break', startsAt: '11:40', endsAt: '12:20', isBreak: true },
      { label: 'Period 6', startsAt: '12:20', endsAt: '13:00' },
      { label: 'Period 7', startsAt: '13:00', endsAt: '13:40' },
    ],
  });
  const teaching = bell.filter((p) => !p.isBreak);
  const s2 = ['MTH', 'ENG', 'PHY', 'CHE', 'BIO', 'ECO', 'CIV'];
  const slots = [];
  for (let day = 1; day <= 5; day++) {
    for (const [i, p] of teaching.entries()) slots.push({ day, periodId: p.id, subjectId: c.subjectIds[s2[(i + day * 2) % s2.length]] });
  }
  await call(owner, 'PUT', `timetable/classes/${c.classes.s2.id}`, { slots });

  // ---- books: three months of income and expenses beyond fees
  const entries: [string, string, number, number, string][] = [
    ['expense', 'Diesel and power', 185_000_00, 3, 'Diesel, 400 litres'],
    ['expense', 'Maintenance and repairs', 62_500_00, 12, 'Classroom roof leak, Block B'],
    ['expense', 'Teaching materials', 48_000_00, 20, 'Lab reagents for SS 2 and SS 3'],
    ['income', 'Uniforms and books', 310_000_00, 25, 'New-term uniform sales'],
    ['expense', 'Diesel and power', 172_000_00, 34, 'Diesel, 380 litres'],
    ['income', 'Admission forms', 90_000_00, 40, 'JSS 1 forms at the gate'],
    ['expense', 'Utilities and internet', 35_000_00, 45, 'Starlink and AEDC'],
    ['expense', 'Diesel and power', 168_000_00, 64, 'Diesel, 370 litres'],
    ['income', 'Scratch cards', 45_000_00, 70, 'Result checker cards'],
    ['expense', 'Exams and registration (WAEC, NECO)', 120_000_00, 80, 'NECO centre fee'],
  ];
  for (const [kind, category, amountKobo, ago, description] of entries) {
    await call(owner, 'POST', 'finance/ledger', { kind, category, amountKobo, occurredOn: daysAgo(today, ago), description, method: kind === 'income' ? 'cash' : 'transfer' });
  }

  // ---- payroll: everyone's pay, and last month's run paid
  const pay: Record<string, number> = { admin: 150_000_00, bakare: 140_000_00, musa: 135_000_00, okeke: 130_000_00, adeleke: 120_000_00, yusuf: 115_000_00, ojo: 95_000_00, danjuma: 90_000_00 };
  for (const [key, base] of Object.entries(pay)) {
    await call(owner, 'PUT', `payroll/staff/${c.staffIds[key]}`, {
      baseKobo: base,
      allowances: [{ name: 'Transport', amountKobo: 15_000_00 }],
      deductions: [{ name: 'Pension (8%)', amountKobo: Math.round(base * 0.08) }],
      bankName: 'GTBank',
      accountNumber: String(1_000_000_000 + Math.round(base / 100)).slice(0, 10),
    });
  }
  const lastMonth = daysAgo(today.slice(0, 8) + '01', 1).slice(0, 7);
  const run = await call(owner, 'POST', 'payroll/runs', { month: lastMonth });
  await call(owner, 'POST', `payroll/runs/${run.id}/approve`);
  await call(owner, 'POST', `payroll/runs/${run.id}/paid`);

  // ---- recruitment: an open job with two applicants, and staff sign-in today
  const job = await call(owner, 'POST', 'recruitment/openings', {
    title: 'Chemistry Teacher (SS 1 to SS 3)',
    description: 'We are looking for a Chemistry graduate with a teaching qualification and at least two years’ experience preparing students for WAEC and NECO practicals. Lab management experience is a plus.',
    employmentType: 'Full time',
    closesOn: daysAgo(today, -21),
  });
  const a1 = await call(null, 'POST', `public/schools/gcis-demo/jobs/${job.id}/apply`, { fullName: 'Ifeoma Nwosu', email: 'ifeoma.nwosu@example.com', phone: '08061112233', coverNote: 'B.Sc Industrial Chemistry, PGDE. Four years at a Kubwa secondary school with strong WAEC results.' });
  await call(null, 'POST', `public/schools/gcis-demo/jobs/${job.id}/apply`, { fullName: 'Samuel Adebayo', email: 'samuel.adebayo@example.com', phone: '08079998877' });
  await call(owner, 'PATCH', `recruitment/applications/${a1.id}`, { status: 'shortlisted' });
  await call(c.teacher, 'POST', 'clock/in');

  // ---- hostel: a girls' and a boys' house with SS students in them
  const girls = await call(owner, 'POST', 'hostels', { name: 'Queen Amina House', gender: 'female', warden: 'Mrs. Hauwa Bello', wardenPhone: '08033334444' });
  const boys = await call(owner, 'POST', 'hostels', { name: 'Tafawa Balewa House', gender: 'male', warden: 'Mr. Femi Ogun', wardenPhone: '08055556666' });
  const rooms: Record<string, Json[]> = { female: [], male: [] };
  for (const n of [1, 2]) {
    rooms.female.push(await call(owner, 'POST', `hostels/${girls.id}/rooms`, { name: `Room ${n}`, capacity: 6 }));
    rooms.male.push(await call(owner, 'POST', `hostels/${boys.id}/rooms`, { name: `Room ${n}`, capacity: 6 }));
  }
  const boarders = [...c.classes.s2.roster.slice(0, 8), ...c.classes.s3.roster.slice(0, 6)];
  const used: Record<string, number> = { female: 0, male: 0 };
  for (const s of boarders) {
    const g = s.gender === 'female' ? 'female' : 'male';
    const room = rooms[g][Math.floor(used[g] / 6)];
    if (!room) continue;
    used[g]++;
    await call(owner, 'PUT', 'hostels/allocations', { studentId: s.id, roomId: room.id, bed: String(used[g]) });
  }

  // ---- library
  await call(owner, 'POST', 'library/books', {
    books: [
      { title: 'Things Fall Apart', author: 'Chinua Achebe', category: 'Literature', shelf: 'L1', copies: 6 },
      { title: 'The Lion and the Jewel', author: 'Wole Soyinka', category: 'Literature', shelf: 'L1', copies: 4 },
      { title: 'New School Chemistry for Senior Secondary Schools', author: 'Osei Yaw Ababio', category: 'Chemistry', shelf: 'S2', copies: 5 },
      { title: 'Modern Biology for Senior Secondary Schools', author: 'Sarojini T. Ramalingam', category: 'Biology', shelf: 'S2', copies: 5 },
      { title: 'New General Mathematics SS 2', author: 'M. F. Macrae et al.', category: 'Mathematics', shelf: 'M1', copies: 8 },
      { title: 'Senior Secondary Physics', author: 'P. N. Okeke', category: 'Physics', shelf: 'S1', copies: 4 },
      { title: 'Purple Hibiscus', author: 'Chimamanda Ngozi Adichie', category: 'Literature', shelf: 'L2', copies: 3 },
      { title: 'Oxford Advanced Learner’s Dictionary', author: 'A. S. Hornby', category: 'Reference', shelf: 'R1', copies: 2 },
    ],
  });
  const books: Json[] = await call(owner, 'GET', 'library/books');
  const book = (t: string) => books.find((b) => b.title.startsWith(t))!.id;
  await call(owner, 'POST', 'library/loans', { bookId: book('Things Fall Apart'), studentId: c.classes.s2.roster[0].id, dueOn: daysAgo(today, -10) });
  await call(owner, 'POST', 'library/loans', { bookId: book('Senior Secondary Physics'), studentId: c.classes.s3.roster[1].id, dueOn: daysAgo(today, 3) });
  await call(c.chiamakaToken, 'POST', 'student/library/requests', { bookId: book('New School Chemistry') });

  // ---- transport: one route with Obinna and Chiamaka on it
  const route = await call(owner, 'POST', 'transport/routes', {
    name: 'Gwarinpa – Kubwa',
    vehicle: 'Toyota Hiace, ABJ 482 KY',
    driverName: 'Mr. Danladi Usman',
    driverPhone: '08022223333',
    capacity: 18,
    feeKobo: 45_000_00,
    stops: ['Gwarinpa 3rd Avenue', 'Life Camp junction', 'Kubwa Phase 4', 'Karshi Road'],
    pickupTime: '06:30',
  });
  for (const [i, s] of [c.classes.p4.roster[0], c.classes.s2.roster[0], ...c.classes.j3.roster.slice(0, 5)].entries()) {
    await call(owner, 'PUT', 'transport/riders', { studentId: s.id, routeId: route.id, stop: ['Gwarinpa 3rd Avenue', 'Life Camp junction', 'Kubwa Phase 4'][i % 3] });
  }

  // ---- lessons, with Chiamaka finishing two for points
  const lessons = [
    { subjectId: c.subjectIds.CHE, classId: c.classes.s2.id, title: 'Mole concept in 10 minutes', kind: 'video', url: 'https://www.youtube.com/watch?v=AsqEkF7hcII', minutes: 10, body: 'Watch, then try questions 1 to 5 on page 112 of your textbook.' },
    { subjectId: c.subjectIds.MTH, classId: null, title: 'Quadratic equations by factorisation', kind: 'note', body: 'A quadratic equation has the form ax² + bx + c = 0.\n\n1. Move every term to one side.\n2. Find two numbers that multiply to ac and add to b.\n3. Split the middle term and factorise in pairs.\n4. Set each bracket to zero.\n\nExample: x² + 5x + 6 = 0 → (x + 2)(x + 3) = 0 → x = −2 or x = −3.', minutes: 15 },
    { subjectId: c.subjectIds.PHY, classId: c.classes.s2.id, title: 'Equations of motion', kind: 'video', url: 'https://www.youtube.com/watch?v=d-_eqgj5-K8', minutes: 12 },
    { subjectId: c.subjectIds.ENG, classId: null, title: 'Summary writing: finding the main points', kind: 'note', body: 'Read the passage twice. Underline one main idea per paragraph. Write each point as one short sentence in your own words. Never copy whole sentences from the passage.', minutes: 8 },
    { subjectId: c.subjectIds.BIO, classId: null, title: 'Photosynthesis explained', kind: 'video', url: 'https://www.youtube.com/watch?v=UPBMG5EYydo', minutes: 9 },
  ];
  const made: Json[] = [];
  for (const l of lessons) made.push(await call(owner, 'POST', 'lessons', l));
  for (const l of made.slice(0, 2)) await call(c.chiamakaToken, 'POST', `student/learning/lessons/${l.id}/done`);

  // ---- privacy: the Okafor parent agrees, and asks for a correction
  if (c.parentToken) {
    await call(c.parentToken, 'POST', 'parent/privacy/consent', { data_processing: true, ai_features: true, messages: true });
    await call(c.parentToken, 'POST', 'parent/privacy/requests', { kind: 'correction', details: 'Obinna’s date of birth should be 14 March 2016.' });
  }
}
