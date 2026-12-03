/** The web portal a signed-in user belongs to. */
export type Portal = 'admin' | 'teacher' | 'student' | 'parent' | 'super-admin';

/** What a question is about. Facts and pages are grouped by these so practice mode can answer too. */
export const TOPICS = [
  'today',
  'fees',
  'attendance',
  'results',
  'forecast',
  'scores',
  'tests',
  'teaching',
  'study',
  'messages',
  'schools',
  'questions',
  'billing',
] as const;
export type Topic = (typeof TOPICS)[number];

export interface AgentPage {
  href: string;
  label: string;
  /** One line telling the model (and the user) what the page is for. */
  about: string;
  topics: Topic[];
}

/** Every page the assistant may link to, per portal. Replies can only link to these. */
export const AGENT_PAGES: Record<Portal, AgentPage[]> = {
  admin: [
    { href: '/admin', label: 'Dashboard', about: 'headline numbers for the whole school', topics: ['today'] },
    { href: '/admin/live', label: 'Live Monitor', about: 'what is happening right now: registers, payments, CBT, alerts', topics: ['today', 'attendance'] },
    { href: '/admin/forecast', label: 'Exam Forecast', about: 'predicted WAEC, NECO, JAMB and BECE readiness by student, class and teacher', topics: ['forecast'] },
    { href: '/admin/students', label: 'Students', about: 'add, import and edit students and their parents', topics: [] },
    { href: '/admin/staff', label: 'Staff', about: 'staff accounts and roles', topics: [] },
    { href: '/admin/classes', label: 'Classes & Subjects', about: 'classes, arms, subjects and which teacher takes each', topics: ['scores'] },
    { href: '/admin/results', label: 'Results', about: 'broadsheets, report card comments and publishing results to parents', topics: ['results', 'scores'] },
    { href: '/admin/attendance', label: 'Attendance', about: 'daily registers for every class', topics: ['attendance'] },
    { href: '/admin/fees', label: 'Fees', about: 'fee items, bills, payments and who owes', topics: ['fees'] },
    { href: '/admin/autopilot', label: 'Autopilot', about: 'automatic fee reminders, pay links, instalment plans, weekly parent reports and the daily summary', topics: ['fees', 'messages'] },
    { href: '/admin/messages', label: 'Messages', about: 'send SMS or WhatsApp to all parents or one class, and the message log', topics: ['messages'] },
    { href: '/admin/knowledge', label: 'Knowledge Base', about: 'schemes of work, notes and past questions the AI answers from', topics: ['teaching'] },
    { href: '/admin/lesson-notes', label: 'Lesson Notes', about: 'check and approve teachers’ lesson notes', topics: ['teaching'] },
    { href: '/admin/ai', label: 'AI Usage & Safety', about: 'AI spending, limits and student safety flags', topics: [] },
    { href: '/admin/timetable', label: 'Timetable', about: 'school periods and each class’s weekly timetable, with teacher clash checks', topics: [] },
    { href: '/admin/lessons', label: 'Lessons', about: 'video, audio and written lessons for students, and class points tables', topics: ['teaching', 'study'] },
    { href: '/admin/question-bank', label: 'Question Bank', about: 'copy ready-made WAEC, NECO, BECE and JAMB style questions into your CBT bank', topics: ['questions'] },
    { href: '/admin/finance', label: 'Finance & Payroll', about: 'income and expenses, monthly books, staff pay and payslips', topics: ['fees'] },
    { href: '/admin/cards', label: 'Scratch & ID Cards', about: 'result-checker scratch card PINs and printable ID cards', topics: ['results'] },
    { href: '/admin/facilities', label: 'Facilities', about: 'hostel rooms, the library and school bus routes', topics: [] },
    { href: '/admin/recruitment', label: 'Recruitment', about: 'job openings, applicants and staff sign-in times', topics: [] },
    { href: '/admin/privacy', label: 'Privacy (NDPA)', about: 'parent consent and data requests', topics: [] },
    { href: '/admin/billing', label: 'Plan & Billing', about: 'your LearnPeak plan, trial and subscription bills', topics: ['billing'] },
  ],
  teacher: [
    { href: '/teacher', label: 'Dashboard', about: 'your classes, registers and score sheets at a glance', topics: ['today'] },
    { href: '/teacher/live', label: 'Live Monitor', about: 'your classes right now: registers, CBT in progress, alerts', topics: ['today', 'attendance'] },
    { href: '/teacher/forecast', label: 'Exam Forecast', about: 'predicted exam readiness for your students', topics: ['forecast'] },
    { href: '/teacher/classes', label: 'My Classes', about: 'your classes and students', topics: [] },
    { href: '/teacher/scores', label: 'Score Entry', about: 'enter CA and exam scores, or snap a photo of a score sheet', topics: ['scores'] },
    { href: '/teacher/attendance', label: 'Attendance', about: 'take today’s register', topics: ['attendance'] },
    { href: '/teacher/cbt', label: 'CBT Tests', about: 'question bank, timed tests and their results', topics: ['tests'] },
    { href: '/teacher/assistant?tab=lessons', label: 'Lesson notes & plans', about: 'AI lesson notes and plans from the scheme of work', topics: ['teaching'] },
    { href: '/teacher/assistant?tab=tests', label: 'Tests & marking schemes', about: 'AI tests and exams with marking schemes', topics: ['teaching', 'tests'] },
    { href: '/teacher/assistant?tab=marking', label: 'Mark answers', about: 'AI help marking written answers against a rubric', topics: ['teaching', 'scores'] },
    { href: '/teacher/assistant?tab=remarks', label: 'Report remarks', about: 'AI report card remarks for a whole class', topics: ['results'] },
    { href: '/teacher/assistant?tab=watch', label: 'Students to watch', about: 'students falling behind in your subjects', topics: ['forecast'] },
    { href: '/teacher/report-card', label: 'Report Cards', about: 'report card comments for your form class', topics: ['results'] },
    { href: '/teacher/lesson-notes', label: 'Lesson Notes', about: 'your lesson notes book', topics: ['teaching'] },
    { href: '/teacher/knowledge', label: 'Knowledge Base', about: 'upload schemes of work and notes', topics: ['teaching'] },
    { href: '/teacher/timetable', label: 'Timetable', about: 'your weekly timetable', topics: [] },
    { href: '/teacher/lessons', label: 'Lessons', about: 'add video, audio and written lessons for your subjects', topics: ['teaching'] },
    { href: '/teacher/question-bank', label: 'Question Bank', about: 'copy ready-made exam questions into your CBT bank', topics: ['questions', 'tests'] },
    { href: '/teacher/payslips', label: 'Payslips', about: 'your monthly payslips', topics: [] },
  ],
  student: [
    { href: '/student', label: 'Dashboard', about: 'your day at a glance', topics: ['today'] },
    { href: '/student/subjects', label: 'My Subjects', about: 'the subjects you take', topics: [] },
    { href: '/student/tutor', label: 'AI Tutor', about: 'step-by-step explanations, worked examples and quizzes for any topic', topics: ['study'] },
    { href: '/student/prep', label: 'Exam Prep', about: 'WAEC, NECO, JAMB and BECE practice, timed mocks, readiness and a study plan', topics: ['forecast', 'study', 'tests'] },
    { href: '/student/cbt', label: 'CBT Tests', about: 'tests your teachers have set', topics: ['tests'] },
    { href: '/student/results', label: 'My Results', about: 'your released report cards', topics: ['results'] },
    { href: '/student/timetable', label: 'Timetable', about: 'your class timetable', topics: [] },
    { href: '/student/lessons', label: 'Lessons', about: 'lessons from your teachers, your points, badges and class table', topics: ['study'] },
    { href: '/student/library', label: 'Library', about: 'find and ask for library books', topics: ['study'] },
  ],
  parent: [
    { href: '/parent', label: 'Dashboard', about: 'each child at a glance', topics: ['today'] },
    { href: '/parent/results', label: 'Results', about: 'released report cards', topics: ['results'] },
    { href: '/parent/forecast', label: 'Exam Forecast', about: 'how ready your child is for WAEC, NECO, JAMB or BECE', topics: ['forecast'] },
    { href: '/parent/fees', label: 'Fees & Payments', about: 'fee bills, balances and paying online', topics: ['fees'] },
    { href: '/parent/attendance', label: 'Attendance', about: 'attendance day by day', topics: ['attendance'] },
    { href: '/parent/messages', label: 'Messages', about: 'messages the school has sent you', topics: ['messages'] },
    { href: '/parent/school-life', label: 'School Life', about: 'your child’s timetable, school bus, boarding and library books', topics: [] },
    { href: '/parent/privacy', label: 'Privacy', about: 'your data choices and data requests', topics: [] },
  ],
  'super-admin': [
    { href: '/super-admin', label: 'Dashboard', about: 'the platform at a glance', topics: ['today'] },
    { href: '/super-admin/schools', label: 'Schools', about: 'every school with headline counts and AI limits', topics: ['schools'] },
    { href: '/super-admin/billing', label: 'Billing', about: 'plans and what schools would pay', topics: ['billing'] },
    { href: '/super-admin/question-bank', label: 'Question Bank', about: 'the shared LearnPeak question bank schools copy from', topics: ['questions'] },
    { href: '/super-admin/partners', label: 'Partners', about: 'agents who refer schools and their commission', topics: ['billing', 'schools'] },
    { href: '/super-admin/users', label: 'Platform Users', about: 'LearnPeak team accounts', topics: [] },
  ],
};

/** Words that point a question at a topic, checked in this order. */
const KEYWORDS: [Topic, RegExp][] = [
  ['fees', /\b(fees?|owe|owing|owed|debt|debtors?|pay|paid|paying|payments?|balance|bills?|invoices?|paystack|money|collect\w*|naira|instal+ments?)\b|₦/i],
  ['attendance', /\b(attendance|absent\w*|absence|register|present|late|came to school|missed school)\b/i],
  ['forecast', /\b(waec|neco|jamb|utme|bece|forecast\w*|at[- ]risk|risk|ready|readiness|pass|credits?|fail\w*|predict\w*)\b/i],
  ['scores', /\b(score ?sheets?|enter (the )?scores?|scores?|marks?|ca\b|continuous assessment)\b/i],
  ['results', /\b(results?|report cards?|broadsheets?|grades?|positions?|average|performance|doing in school|how is (my )?(child|son|daughter|ward))\b/i],
  ['tests', /\b(cbt|tests?|mocks?|quiz(zes)?|exam practice|practice questions)\b/i],
  ['teaching', /\b(lesson|lesson notes?|lesson plans?|scheme of work|syllabus|teach\w*|remarks?|rubric|marking scheme)\b/i],
  ['study', /\b(explain|study|learn|topic|understand|homework|revise|revision|practi[cs]e|solve|how do i|what is|define)\b/i],
  ['messages', /\b(messages?|sms|whatsapp|notify|notification|remind\w*|announce\w*|emails?|broadcast|circular)\b/i],
  ['schools', /\b(schools?|onboard\w*|sign[- ]?ups?)\b/i],
  ['questions', /\b(question bank|questions)\b/i],
  ['billing', /\b(billing|subscriptions?|revenue|plans? and pricing|pricing)\b/i],
  ['today', /\b(today|summary|brief|overview|status|update|happening|going on|how are things|dashboard)\b/i],
];

/** Topics a message is about, most specific first, limited to the ones this portal has facts for. */
export function topicsFor(text: string, available: Topic[]): Topic[] {
  const out: Topic[] = [];
  for (const [topic, re] of KEYWORDS) if (available.includes(topic) && re.test(text) && !out.includes(topic)) out.push(topic);
  return out;
}

export function pagesFor(portal: Portal, topic: Topic): AgentPage[] {
  return AGENT_PAGES[portal].filter((p) => p.topics.includes(topic));
}
