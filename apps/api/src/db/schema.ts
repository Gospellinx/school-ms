import {
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { AssessmentComponent, FollowUpChannel, GradingScale, Instalment, MarkSuggestion, OutlineEntry, RubricPoint, SequenceStep } from '@school-ms/core';

/**
 * Every table except `schools` carries school_id and is protected by a Postgres
 * row-level security policy (see drizzle/0001_row_level_security.sql), so one school
 * can never read another school's rows even if a query forgets a filter.
 */

export const sectionKind = pgEnum('section_kind', ['nursery', 'primary', 'junior_secondary', 'senior_secondary']);
export const staffRole = pgEnum('staff_role', ['proprietor', 'admin', 'teacher']);
export const gender = pgEnum('gender', ['male', 'female']);

const id = () => uuid('id').primaryKey().defaultRandom();
const schoolId = () =>
  uuid('school_id')
    .notNull()
    .references(() => schools.id, { onDelete: 'cascade' });
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const schools = pgTable('schools', {
  id: id(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  motto: text('motto'),
  address: text('address'),
  phone: text('phone'),
  email: text('email'),
  /** Paystack subaccount that receives this school's fee payments (settles to the school's bank). */
  paystackSubaccountCode: text('paystack_subaccount_code'),
  /** When true, parents and students cannot open a report card while that term's fees are owed. */
  withholdResultsForDebt: boolean('withhold_results_for_debt').notNull().default(false),
  /** Monthly AI spending cap in US cents (Claude bills in dollars). Set by the LearnPeak team. */
  aiMonthlyBudgetCents: integer('ai_monthly_budget_cents').notNull().default(10000),
  /** AI tutor messages and explanations a student may use per day; null uses the platform default. */
  aiStudentDailyLimit: integer('ai_student_daily_limit'),
  /** LearnPeak plan (see `plans`). New schools start on a free trial of every feature. */
  planKey: text('plan_key').notNull().default('trial'),
  /** When the free trial ends; after it the school falls back to the free plan until it pays. */
  trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
  /** The paid plan covers the school until this date. */
  paidUntil: date('paid_until'),
  /** The partner (reseller) who brought the school in, if any. */
  partnerId: uuid('partner_id'),
  createdAt: createdAt(),
});

export const staff = pgTable(
  'staff',
  {
    id: id(),
    schoolId: schoolId(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: staffRole('role').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('staff_school_email').on(t.schoolId, t.email)],
);

/** A school section such as Nursery, Primary, JSS or SS, each with its own grading and score split. */
export const sections = pgTable('sections', {
  id: id(),
  schoolId: schoolId(),
  name: text('name').notNull(),
  kind: sectionKind('kind').notNull(),
  gradingScale: jsonb('grading_scale').$type<GradingScale>().notNull(),
  components: jsonb('components').$type<AssessmentComponent[]>().notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const academicSessions = pgTable(
  'academic_sessions',
  {
    id: id(),
    schoolId: schoolId(),
    name: text('name').notNull(),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
  },
  (t) => [uniqueIndex('session_school_name').on(t.schoolId, t.name)],
);

export const terms = pgTable(
  'terms',
  {
    id: id(),
    schoolId: schoolId(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => academicSessions.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    name: text('name').notNull(),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    isCurrent: boolean('is_current').notNull().default(false),
  },
  (t) => [uniqueIndex('term_session_number').on(t.sessionId, t.number)],
);

export const classes = pgTable(
  'classes',
  {
    id: id(),
    schoolId: schoolId(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    arm: text('arm').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Form (class) teacher: takes the daily register. */
    formTeacherId: uuid('form_teacher_id').references(() => staff.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('class_school_name_arm').on(t.schoolId, t.name, t.arm)],
);

export const subjects = pgTable(
  'subjects',
  {
    id: id(),
    schoolId: schoolId(),
    name: text('name').notNull(),
    code: text('code').notNull(),
  },
  (t) => [uniqueIndex('subject_school_code').on(t.schoolId, t.code)],
);

/** Which subjects a class takes, and which teacher enters its scores. */
export const classSubjects = pgTable(
  'class_subjects',
  {
    id: id(),
    schoolId: schoolId(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    teacherId: uuid('teacher_id').references(() => staff.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('class_subject_unique').on(t.classId, t.subjectId)],
);

export const students = pgTable(
  'students',
  {
    id: id(),
    schoolId: schoolId(),
    admissionNumber: text('admission_number').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    otherNames: text('other_names'),
    gender: gender('gender'),
    dateOfBirth: date('date_of_birth'),
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
    /** Hash of the student's login PIN for CBT and exam prep. */
    pinHash: text('pin_hash'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('student_school_admission').on(t.schoolId, t.admissionNumber)],
);

/** One row per student, subject and term. `scores` maps assessment component keys to marks. */
export const scores = pgTable(
  'scores',
  {
    id: id(),
    schoolId: schoolId(),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    scores: jsonb('scores').$type<Record<string, number>>().notNull(),
    enteredBy: uuid('entered_by').references(() => staff.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('score_term_subject_student').on(t.termId, t.subjectId, t.studentId)],
);

export const reportComments = pgTable(
  'report_comments',
  {
    id: id(),
    schoolId: schoolId(),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    teacherComment: text('teacher_comment'),
    headComment: text('head_comment'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('comment_term_student').on(t.termId, t.studentId)],
);

// ---------------------------------------------------------------- Parents

export const messageChannel = pgEnum('message_channel', ['sms', 'whatsapp', 'email']);

/** A parent or guardian. Identified by phone number, which is how they log in. */
export const guardians = pgTable(
  'guardians',
  {
    id: id(),
    schoolId: schoolId(),
    fullName: text('full_name').notNull(),
    /** International form without the plus sign, e.g. 2348031234567. */
    phone: text('phone').notNull(),
    email: text('email'),
    preferredChannel: messageChannel('preferred_channel').notNull().default('sms'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('guardian_school_phone').on(t.schoolId, t.phone)],
);

export const studentGuardians = pgTable(
  'student_guardians',
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianId: uuid('guardian_id')
      .notNull()
      .references(() => guardians.id, { onDelete: 'cascade' }),
    relationship: text('relationship'),
  },
  (t) => [uniqueIndex('student_guardian_unique').on(t.studentId, t.guardianId), index('student_guardians_guardian').on(t.guardianId)],
);

/** One-time login codes sent to parents by SMS. Only a hash is stored. */
export const loginCodes = pgTable('login_codes', {
  id: id(),
  schoolId: schoolId(),
  guardianId: uuid('guardian_id')
    .notNull()
    .references(() => guardians.id, { onDelete: 'cascade' }),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** A class's results for a term become visible to parents and students only once published. */
export const resultPublications = pgTable(
  'result_publications',
  {
    id: id(),
    schoolId: schoolId(),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    publishedBy: uuid('published_by').references(() => staff.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('publication_term_class').on(t.termId, t.classId)],
);

// ---------------------------------------------------------------- Attendance

export const attendanceStatus = pgEnum('attendance_status', ['present', 'absent', 'late', 'excused']);

/** The daily register: one mark per student per school day. */
export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: id(),
    schoolId: schoolId(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    status: attendanceStatus('status').notNull(),
    note: text('note'),
    markedBy: uuid('marked_by').references(() => staff.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('attendance_student_date').on(t.studentId, t.date), index('attendance_class_date').on(t.classId, t.date)],
);

// ---------------------------------------------------------------- Fees

/** A fee for a term: whole school, one section (e.g. all of SS) or one class. Amounts are in kobo. */
export const feeItems = pgTable('fee_items', {
  id: id(),
  schoolId: schoolId(),
  termId: uuid('term_id')
    .notNull()
    .references(() => terms.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  amountKobo: integer('amount_kobo').notNull(),
  sectionId: uuid('section_id').references(() => sections.id, { onDelete: 'cascade' }),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
});

export const invoiceStatus = pgEnum('invoice_status', ['unpaid', 'part_paid', 'paid']);

/** What one student owes for one term. */
export const invoices = pgTable(
  'invoices',
  {
    id: id(),
    schoolId: schoolId(),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    number: text('number').notNull(),
    totalKobo: integer('total_kobo').notNull(),
    paidKobo: integer('paid_kobo').notNull().default(0),
    status: invoiceStatus('status').notNull().default('unpaid'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('invoice_term_student').on(t.termId, t.studentId), uniqueIndex('invoice_school_number').on(t.schoolId, t.number)],
);

export const invoiceLines = pgTable('invoice_lines', {
  id: id(),
  schoolId: schoolId(),
  invoiceId: uuid('invoice_id')
    .notNull()
    .references(() => invoices.id, { onDelete: 'cascade' }),
  feeItemId: uuid('fee_item_id').references(() => feeItems.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  amountKobo: integer('amount_kobo').notNull(),
});

export const paymentMethod = pgEnum('payment_method', ['paystack', 'cash', 'bank_transfer', 'pos']);
export const paymentStatus = pgEnum('payment_status', ['pending', 'success', 'failed', 'abandoned']);

export const payments = pgTable(
  'payments',
  {
    id: id(),
    schoolId: schoolId(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    amountKobo: integer('amount_kobo').notNull(),
    method: paymentMethod('method').notNull(),
    status: paymentStatus('status').notNull(),
    /** Our reference, also sent to Paystack. Globally unique. */
    reference: text('reference').notNull().unique(),
    guardianId: uuid('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
    recordedBy: uuid('recorded_by').references(() => staff.id, { onDelete: 'set null' }),
    note: text('note'),
    channel: text('channel'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    providerData: jsonb('provider_data').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index('payments_invoice').on(t.invoiceId)],
);

// ---------------------------------------------------------------- Messaging

export const notificationStatus = pgEnum('notification_status', ['queued', 'sending', 'sent', 'failed']);

/** Outbox of SMS and WhatsApp messages to parents. A background worker sends queued rows. */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    schoolId: schoolId(),
    channel: messageChannel('channel').notNull(),
    /** A phone number for SMS and WhatsApp, an address for email. */
    to: text('to').notNull(),
    /** Email subject line; empty for SMS and WhatsApp. */
    subject: text('subject'),
    body: text('body').notNull(),
    /** e.g. attendance_absent, results_published, payment_received, fee_reminder, broadcast */
    kind: text('kind').notNull(),
    guardianId: uuid('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    status: notificationStatus('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    providerRef: text('provider_ref'),
    error: text('error'),
    createdAt: createdAt(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [index('notifications_status').on(t.status, t.createdAt)],
);

// ---------------------------------------------------------------- CBT and question bank

export const examTag = pgEnum('exam_tag', ['school', 'bece', 'waec', 'neco', 'jamb']);

export interface QuestionOption {
  key: string;
  text: string;
}

/** Objective (multiple-choice) questions, tagged by subject, topic and exam. */
export const questions = pgTable(
  'questions',
  {
    id: id(),
    schoolId: schoolId(),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    topic: text('topic').notNull(),
    body: text('body').notNull(),
    options: jsonb('options').$type<QuestionOption[]>().notNull(),
    answer: text('answer').notNull(),
    explanation: text('explanation'),
    exam: examTag('exam').notNull().default('school'),
    year: integer('year'),
    /** Which section the question suits, e.g. senior_secondary for WAEC. */
    sectionKind: sectionKind('section_kind'),
    source: text('source').notNull().default('teacher'),
    createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('questions_subject_topic').on(t.subjectId, t.topic)],
);

export const cbtTestStatus = pgEnum('cbt_test_status', ['draft', 'published', 'closed']);
/** class: a test for students in their classes; entrance: an admissions entrance exam sat by applicants. */
export const cbtTestPurpose = pgEnum('cbt_test_purpose', ['class', 'entrance']);

export const cbtTests = pgTable('cbt_tests', {
  id: id(),
  schoolId: schoolId(),
  title: text('title').notNull(),
  subjectId: uuid('subject_id')
    .notNull()
    .references(() => subjects.id, { onDelete: 'cascade' }),
  termId: uuid('term_id').references(() => terms.id, { onDelete: 'set null' }),
  durationMinutes: integer('duration_minutes').notNull(),
  opensAt: timestamp('opens_at', { withTimezone: true }),
  closesAt: timestamp('closes_at', { withTimezone: true }),
  status: cbtTestStatus('status').notNull().default('draft'),
  purpose: cbtTestPurpose('purpose').notNull().default('class'),
  shuffleQuestions: boolean('shuffle_questions').notNull().default(true),
  /** Show score and corrections to the student after submitting. */
  showResults: boolean('show_results').notNull().default(true),
  /** If set, the CBT score can be pushed into this score component (e.g. ca1) for the term. */
  scoreComponent: text('score_component'),
  createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const cbtTestQuestions = pgTable(
  'cbt_test_questions',
  {
    id: id(),
    schoolId: schoolId(),
    testId: uuid('test_id')
      .notNull()
      .references(() => cbtTests.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    marks: integer('marks').notNull().default(1),
  },
  (t) => [uniqueIndex('cbt_test_question_unique').on(t.testId, t.questionId)],
);

export const cbtTestClasses = pgTable(
  'cbt_test_classes',
  {
    id: id(),
    schoolId: schoolId(),
    testId: uuid('test_id')
      .notNull()
      .references(() => cbtTests.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('cbt_test_class_unique').on(t.testId, t.classId)],
);

export const attemptKind = pgEnum('attempt_kind', ['test', 'practice', 'mock']);

/** What a timed mock exam covers, so the review can score each subject (JAMB has four). */
export interface MockInfo {
  exam: 'waec' | 'neco' | 'jamb' | 'bece';
  size: 'full' | 'short';
  subjects: { subjectId: string; name: string; count: number }[];
}

/** A student's sitting of a CBT test, or a self-paced practice set from exam prep. */
export const cbtAttempts = pgTable(
  'cbt_attempts',
  {
    id: id(),
    schoolId: schoolId(),
    kind: attemptKind('kind').notNull(),
    testId: uuid('test_id').references(() => cbtTests.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    /** Question ids in the order this student sees them. */
    questionIds: jsonb('question_ids').$type<string[]>().notNull(),
    answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    deadline: timestamp('deadline', { withTimezone: true }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    score: doublePrecision('score'),
    maxScore: doublePrecision('max_score'),
    percentage: doublePrecision('percentage'),
    /** Practice and mocks aimed at an external exam. */
    exam: examTag('exam'),
    mock: jsonb('mock').$type<MockInfo>(),
  },
  (t) => [uniqueIndex('cbt_attempt_test_student').on(t.testId, t.studentId), index('cbt_attempts_student').on(t.studentId)],
);

// ---------------------------------------------------------------- AI

/** Cached AI explanations, so each question and wrong option is explained once per school. */
export const questionExplanations = pgTable(
  'question_explanations',
  {
    id: id(),
    schoolId: schoolId(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    chosenKey: text('chosen_key').notNull(),
    text: text('text').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('explanation_question_choice').on(t.questionId, t.chosenKey)],
);

/** Every AI call, for cost tracking and per-student daily limits. */
export const aiUsage = pgTable(
  'ai_usage',
  {
    id: id(),
    schoolId: schoolId(),
    feature: text('feature').notNull(),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'set null' }),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    /** Estimated cost in millionths of a US dollar, from the model's list price. */
    costMicroUsd: integer('cost_micro_usd').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('ai_usage_student_day').on(t.studentId, t.createdAt), index('ai_usage_school_month').on(t.schoolId, t.createdAt)],
);

// ---------------------------------------------------------------- Knowledge base

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

export const kbKind = pgEnum('kb_kind', ['scheme_of_work', 'lesson_note', 'lesson_plan', 'past_questions', 'textbook', 'marking_scheme', 'other']);
/** processing: being read; ready: searchable; needs_ai: a scan or photo waiting for AI to read it; failed: could not be read. */
export const kbStatus = pgEnum('kb_status', ['processing', 'ready', 'needs_ai', 'failed']);

/** A document a teacher or admin uploaded: scheme of work, lesson note, past questions, textbook. */
export const kbDocuments = pgTable(
  'kb_documents',
  {
    id: id(),
    schoolId: schoolId(),
    title: text('title').notNull(),
    kind: kbKind('kind').notNull(),
    subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'cascade' }),
    /** Class level as the school names it, e.g. "SS 2" (matches classes.name). Null means every level. */
    classLevel: text('class_level'),
    /** 1, 2 or 3. Null means the whole year. */
    termNumber: integer('term_number'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    status: kbStatus('status').notNull().default('processing'),
    error: text('error'),
    chunkCount: integer('chunk_count').notNull().default(0),
    /** Weekly topics read from a scheme of work. */
    outline: jsonb('outline').$type<OutlineEntry[]>().notNull().default([]),
    visibleToStudents: boolean('visible_to_students').notNull().default(true),
    uploadedBy: uuid('uploaded_by').references(() => staff.id, { onDelete: 'set null' }),
    /** Week of term a lesson note or plan is for, so it lines up with the scheme of work. */
    week: integer('week'),
    /** The head of school or HOD who checked a lesson note or plan, as inspectors expect. */
    vettedBy: uuid('vetted_by').references(() => staff.id, { onDelete: 'set null' }),
    vettedAt: timestamp('vetted_at', { withTimezone: true }),
    vetComment: text('vet_comment'),
    createdAt: createdAt(),
  },
  (t) => [index('kb_documents_subject').on(t.schoolId, t.subjectId)],
);

/** The original uploaded file, kept so it can be re-read (e.g. by AI once a key is added) or downloaded. */
export const kbFiles = pgTable('kb_files', {
  id: id(),
  schoolId: schoolId(),
  documentId: uuid('document_id')
    .notNull()
    .unique()
    .references(() => kbDocuments.id, { onDelete: 'cascade' }),
  data: bytea('data').notNull(),
});

/** Searchable passages of a document. A generated tsvector column (see migration 0007) powers search. */
export const kbChunks = pgTable(
  'kb_chunks',
  {
    id: id(),
    schoolId: schoolId(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => kbDocuments.id, { onDelete: 'cascade' }),
    ordinal: integer('ordinal').notNull(),
    locator: text('locator'),
    text: text('text').notNull(),
  },
  (t) => [index('kb_chunks_document').on(t.documentId)],
);

// ---------------------------------------------------------------- AI tutor

export interface Citation {
  documentId: string;
  title: string;
  locator: string | null;
  kind: string;
}

export interface TutorQuiz {
  question: string;
  options: QuestionOption[];
  answer: string;
  explanation: string;
  /** Set when the quiz came from the school's question bank. */
  questionId?: string;
}

/** One chat with the tutor, about one subject (and usually one topic). */
export const tutorConversations = pgTable(
  'tutor_conversations',
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    topic: text('topic'),
    title: text('title').notNull(),
    /** A message in it needed a safeguarding or content check. Leadership sees flagged chats. */
    flagged: boolean('flagged').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('tutor_conversations_student').on(t.studentId, t.updatedAt)],
);

export const tutorRole = pgEnum('tutor_role', ['student', 'tutor']);

export const tutorMessages = pgTable(
  'tutor_messages',
  {
    id: id(),
    schoolId: schoolId(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => tutorConversations.id, { onDelete: 'cascade' }),
    role: tutorRole('role').notNull(),
    /** What the student asked for: ask, explain, example, quiz or hint. */
    intent: text('intent'),
    content: text('content').notNull(),
    citations: jsonb('citations').$type<Citation[]>().notNull().default([]),
    quiz: jsonb('quiz').$type<TutorQuiz>(),
    quizAnswer: text('quiz_answer'),
    quizCorrect: boolean('quiz_correct'),
    /** Safety category if the student's message was flagged. */
    safety: text('safety'),
    /** ai, offline (stand-in without an AI key) or safety (fixed reply). */
    source: text('source').notNull().default('ai'),
    createdAt: createdAt(),
  },
  (t) => [index('tutor_messages_conversation').on(t.conversationId, t.createdAt)],
);

/** An external exam a student is preparing for, with the date, for the countdown plan. */
export const examGoals = pgTable(
  'exam_goals',
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    exam: examTag('exam').notNull(),
    examDate: date('exam_date').notNull(),
    subjectIds: jsonb('subject_ids').$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('exam_goal_student_exam').on(t.studentId, t.exam)],
);

// ---------------------------------------------------------------- Teacher assistant: essay and theory marking

/** A written question a teacher marks against a rubric, for one class and subject. */
export const essayTasks = pgTable(
  'essay_tasks',
  {
    id: id(),
    schoolId: schoolId(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    /** The term and score component (e.g. ca2) confirmed marks can be sent to. */
    termId: uuid('term_id').references(() => terms.id, { onDelete: 'set null' }),
    scoreComponent: text('score_component'),
    title: text('title').notNull(),
    question: text('question').notNull(),
    rubric: jsonb('rubric').$type<RubricPoint[]>().notNull(),
    maxMarks: doublePrecision('max_marks').notNull(),
    createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('essay_tasks_class').on(t.schoolId, t.classId)],
);

export const essayScriptStatus = pgEnum('essay_script_status', ['suggested', 'confirmed']);

/** One student's answer to an essay task, the suggested marks, and the teacher's final mark. */
export const essayScripts = pgTable(
  'essay_scripts',
  {
    id: id(),
    schoolId: schoolId(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => essayTasks.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    answer: text('answer').notNull(),
    /** ai: marked by Claude; keywords: the rough stand-in used without AI. */
    suggestion: jsonb('suggestion').$type<MarkSuggestion & { source: 'ai' | 'keywords' }>(),
    awarded: doublePrecision('awarded'),
    teacherNote: text('teacher_note'),
    status: essayScriptStatus('status').notNull().default('suggested'),
    markedBy: uuid('marked_by').references(() => staff.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('essay_script_task_student').on(t.taskId, t.studentId)],
);

// ---------------------------------------------------------------- School website and admissions

export interface SiteHighlight {
  title: string;
  text: string;
}

/** The school's public website: one row per school, edited by leadership, served at /s/<slug>. */
export const schoolSites = pgTable('school_sites', {
  id: id(),
  schoolId: schoolId().unique(),
  published: boolean('published').notNull().default(false),
  tagline: text('tagline'),
  about: text('about'),
  heroImageUrl: text('hero_image_url'),
  logoUrl: text('logo_url'),
  /** Brand colour for the site, e.g. #1d4ed8. */
  accentColor: text('accent_color'),
  highlights: jsonb('highlights').$type<SiteHighlight[]>().notNull().default([]),
  gallery: jsonb('gallery').$type<string[]>().notNull().default([]),
  whatsapp: text('whatsapp'),
  mapUrl: text('map_url'),
  /** Admissions */
  admissionsOpen: boolean('admissions_open').notNull().default(false),
  admissionSession: text('admission_session'),
  /** Application form fee in kobo. 0 means applying is free. */
  applicationFeeKobo: integer('application_fee_kobo').notNull().default(0),
  admissionInstructions: text('admission_instructions'),
  /** Who gets an email when a new application arrives. */
  admissionsEmail: text('admissions_email'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A class applicants can apply into, with its entrance exam and pass mark. */
export const admissionClasses = pgTable(
  'admission_classes',
  {
    id: id(),
    schoolId: schoolId(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    /** Entrance exam (a CBT test with purpose 'entrance'); null means no exam for this class. */
    entranceTestId: uuid('entrance_test_id').references(() => cbtTests.id, { onDelete: 'set null' }),
    /** Percentage at or above which an applicant is recommended for an offer. */
    passMark: integer('pass_mark'),
    seats: integer('seats'),
    open: boolean('open').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('admission_class_unique').on(t.schoolId, t.classId)],
);

export const applicationStatus = pgEnum('application_status', [
  'pending_payment',
  'applied',
  'exam',
  'offered',
  'accepted',
  'enrolled',
  'rejected',
  'withdrawn',
]);

/** One child's application for admission, from the public form to enrolment. */
export const applications = pgTable(
  'applications',
  {
    id: id(),
    schoolId: schoolId(),
    /** Human reference the family quotes, e.g. ADM-2026-0007. */
    reference: text('reference').notNull(),
    admissionClassId: uuid('admission_class_id')
      .notNull()
      .references(() => admissionClasses.id, { onDelete: 'restrict' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    status: applicationStatus('status').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    otherNames: text('other_names'),
    gender: gender('gender'),
    dateOfBirth: date('date_of_birth'),
    previousSchool: text('previous_school'),
    parentName: text('parent_name').notNull(),
    parentEmail: text('parent_email').notNull(),
    /** International form, e.g. 2348031234567. */
    parentPhone: text('parent_phone').notNull(),
    relationship: text('relationship'),
    address: text('address'),
    notes: text('notes'),
    /** Application fee */
    feeKobo: integer('fee_kobo').notNull().default(0),
    feeReference: text('fee_reference').unique(),
    feePaidAt: timestamp('fee_paid_at', { withTimezone: true }),
    feeMethod: text('fee_method'),
    /** Entrance exam window for this applicant. */
    examTestId: uuid('exam_test_id').references(() => cbtTests.id, { onDelete: 'set null' }),
    examOpensAt: timestamp('exam_opens_at', { withTimezone: true }),
    examClosesAt: timestamp('exam_closes_at', { withTimezone: true }),
    examPercentage: doublePrecision('exam_percentage'),
    /** Offer */
    offerNote: text('offer_note'),
    offeredAt: timestamp('offered_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
    decidedBy: uuid('decided_by').references(() => staff.id, { onDelete: 'set null' }),
    /** Enrolment */
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('application_school_reference').on(t.schoolId, t.reference),
    index('applications_status').on(t.schoolId, t.status, t.createdAt),
  ],
);

/** Timeline of everything that happened to an application: the admissions activity feed. */
export const applicationEvents = pgTable(
  'application_events',
  {
    id: id(),
    schoolId: schoolId(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    /** e.g. submitted, fee_paid, exam_scheduled, exam_started, exam_submitted, offered, accepted, enrolled, rejected, email_sent, note */
    kind: text('kind').notNull(),
    detail: text('detail'),
    staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('application_events_recent').on(t.schoolId, t.createdAt), index('application_events_app').on(t.applicationId)],
);

/** An applicant's sitting of the entrance exam. Graded with the same CBT engine as student tests. */
export const applicantExamAttempts = pgTable(
  'applicant_exam_attempts',
  {
    id: id(),
    schoolId: schoolId(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    testId: uuid('test_id')
      .notNull()
      .references(() => cbtTests.id, { onDelete: 'cascade' }),
    questionIds: jsonb('question_ids').$type<string[]>().notNull(),
    answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    deadline: timestamp('deadline', { withTimezone: true }).notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    score: doublePrecision('score'),
    maxScore: doublePrecision('max_score'),
    percentage: doublePrecision('percentage'),
  },
  (t) => [uniqueIndex('applicant_attempt_unique').on(t.applicationId, t.testId)],
);

export const emailStatus = pgEnum('email_status', ['queued', 'sending', 'sent', 'failed', 'skipped']);

/**
 * Outbox of emails (admissions follow-ups). Rows can wait until `sendAfter`, and are skipped
 * if the application has moved on from `onlyIfStatus` by then (e.g. the fee reminder after paying).
 */
export const emailOutbox = pgTable(
  'email_outbox',
  {
    id: id(),
    schoolId: schoolId(),
    to: text('to').notNull(),
    subject: text('subject').notNull(),
    text: text('text').notNull(),
    kind: text('kind').notNull(),
    applicationId: uuid('application_id').references(() => applications.id, { onDelete: 'cascade' }),
    onlyIfStatus: text('only_if_status'),
    sendAfter: timestamp('send_after', { withTimezone: true }).notNull().defaultNow(),
    status: emailStatus('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    providerRef: text('provider_ref'),
    error: text('error'),
    createdAt: createdAt(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [index('email_outbox_due').on(t.status, t.sendAfter), index('email_outbox_application').on(t.applicationId)],
);

export const tenantTables = [
  'result_pins',
  'timetable_periods',
  'timetable_slots',
  'ledger_entries',
  'staff_pay',
  'payroll_runs',
  'payslips',
  'job_openings',
  'job_applications',
  'staff_clock',
  'hostels',
  'hostel_rooms',
  'hostel_allocations',
  'library_books',
  'library_loans',
  'transport_routes',
  'transport_assignments',
  'lessons',
  'student_points',
  'consents',
  'data_requests',
  'staff',
  'sections',
  'academic_sessions',
  'terms',
  'classes',
  'subjects',
  'class_subjects',
  'students',
  'scores',
  'report_comments',
  'guardians',
  'student_guardians',
  'login_codes',
  'result_publications',
  'attendance_records',
  'fee_items',
  'invoices',
  'invoice_lines',
  'payments',
  'notifications',
  'questions',
  'cbt_tests',
  'cbt_test_questions',
  'cbt_test_classes',
  'cbt_attempts',
  'question_explanations',
  'ai_usage',
  'kb_documents',
  'kb_files',
  'kb_chunks',
  'tutor_conversations',
  'tutor_messages',
  'exam_goals',
  'essay_tasks',
  'essay_scripts',
  'automation_settings',
  'follow_up_sequences',
  'automation_runs',
  'instalment_plans',
  'school_sites',
  'admission_classes',
  'applications',
  'application_events',
  'applicant_exam_attempts',
  'email_outbox',
  'agent_files',
  'agent_actions',
] as const;

/**
 * LearnPeak platform staff (super admins). Not tied to a school, so there is no row-level
 * security here; school-scoped transactions (role school_app) cannot read this table.
 */
export const platformAdmins = pgTable('platform_admins', {
  id: id(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- Autopilot (fee recovery and parent follow-ups)

/** Someone who gets the proprietor's daily summary. */
export interface DigestRecipient {
  name: string;
  phone?: string | null;
  email?: string | null;
  channel: 'sms' | 'whatsapp' | 'email';
}

/**
 * One row per school: when the autopilot runs (hours are West Africa Time). Fee recovery and the
 * other follow-ups are switched on per sequence (follow_up_sequences.enabled).
 */
export const automationSettings = pgTable('automation_settings', {
  schoolId: uuid('school_id')
    .primaryKey()
    .references(() => schools.id, { onDelete: 'cascade' }),
  /** Fees fall due this many days after the term starts (instalment plans use their own dates). */
  feeDueDays: integer('fee_due_days').notNull().default(14),
  /** With report cards withheld for debt, parents on an instalment plan that is up to date can still see results. */
  holdAllowsPlans: boolean('hold_allows_plans').notNull().default(true),
  weeklyReport: boolean('weekly_report').notNull().default(false),
  /** 0 = Sunday ... 6 = Saturday */
  weeklyDay: integer('weekly_day').notNull().default(5),
  weeklyHour: integer('weekly_hour').notNull().default(16),
  weeklyChannels: jsonb('weekly_channels').$type<FollowUpChannel[]>().notNull().default(['preferred', 'email']),
  dailySummary: boolean('daily_summary').notNull().default(false),
  dailyHour: integer('daily_hour').notNull().default(18),
  /** Empty means every proprietor, by email. */
  digestRecipients: jsonb('digest_recipients').$type<DigestRecipient[]>().notNull().default([]),
  /** Parents are only messaged from sendFrom up to sendUntil. */
  sendFrom: integer('send_from').notNull().default(7),
  sendUntil: integer('send_until').notNull().default(20),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A timed series of messages that starts when something happens (fees due, a new parent, missed days). */
export const followUpSequences = pgTable(
  'follow_up_sequences',
  {
    id: id(),
    schoolId: schoolId(),
    trigger: text('trigger').$type<'fee_overdue' | 'new_parent' | 'absent_streak'>().notNull(),
    name: text('name').notNull(),
    enabled: boolean('enabled').notNull().default(false),
    steps: jsonb('steps').$type<SequenceStep[]>().notNull(),
    /** Absences in a row before the missed-days sequence starts. */
    threshold: integer('threshold'),
    /** Only things that happen after this start a sequence, so switching one on never messages old parents. */
    enabledAt: timestamp('enabled_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sequence_school_trigger').on(t.schoolId, t.trigger)],
);

/**
 * Every automated send, keyed so it can only happen once (e.g. fee step 2 for one bill and due date).
 * Doubles as the activity feed the school watches.
 */
export const automationRuns = pgTable(
  'automation_runs',
  {
    id: id(),
    schoolId: schoolId(),
    key: text('key').notNull(),
    /** fee_reminder, weekly_report, daily_summary, new_parent, absent_streak */
    kind: text('kind').notNull(),
    step: integer('step'),
    invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    guardianId: uuid('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
    messages: integer('messages').notNull().default(0),
    summary: text('summary'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('automation_run_key').on(t.schoolId, t.key), index('automation_runs_recent').on(t.schoolId, t.createdAt)],
);

/** An agreed schedule for paying a bill in parts. Deleting the row cancels the plan. */
export const instalmentPlans = pgTable(
  'instalment_plans',
  {
    id: id(),
    schoolId: schoolId(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    /** Instalments for what was still owed when the plan was agreed. */
    schedule: jsonb('schedule').$type<Instalment[]>().notNull(),
    /** Already paid when the plan was agreed; only payments after that count towards the instalments. */
    paidBeforeKobo: integer('paid_before_kobo').notNull().default(0),
    note: text('note'),
    createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('instalment_plan_invoice').on(t.invoiceId)],
);

/**
 * Short pay links put in reminders (<portal>/pay/<token>), so a parent can pay without signing in.
 * Looked up before the school is known, so this table has no row-level security; the API only
 * ever reads it by token and then works inside that school.
 */
export const payLinks = pgTable('pay_links', {
  token: text('token').primaryKey(),
  schoolId: schoolId(),
  invoiceId: uuid('invoice_id')
    .notNull()
    .unique()
    .references(() => invoices.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- LearnPeak AI: files, voice notes and confirmed changes

export const agentFileKind = pgEnum('agent_file_kind', ['image', 'pdf', 'document', 'spreadsheet', 'text', 'audio']);

/**
 * A file or voice note someone gave LearnPeak AI in chat. Kept so the assistant can read it again in
 * later turns, and so a change made from it can be traced back to the file. `owner` is
 * "staff:<id>", "parent:<id>" or "student:<id>": only that person (and school leadership) can open it.
 */
export const agentFiles = pgTable(
  'agent_files',
  {
    id: id(),
    schoolId: schoolId(),
    owner: text('owner').notNull(),
    kind: agentFileKind('kind').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    data: bytea('data').notNull(),
    /** Text read from the file (a document's text, or a voice note's transcript). */
    text: text('text'),
    /** A spreadsheet's first sheet as rows of cells, header first. */
    table: jsonb('table').$type<string[][]>(),
    createdAt: createdAt(),
  },
  (t) => [index('agent_files_owner').on(t.schoolId, t.owner, t.createdAt)],
);

export const agentActionStatus = pgEnum('agent_action_status', ['proposed', 'done', 'cancelled', 'failed']);

/**
 * A change LearnPeak AI offered to make (enter scores, mark the register, record a payment, add
 * students). Nothing changes until the person confirms; the row then records who confirmed it,
 * what was saved and when. This table is the audit log of every change made through LearnPeak AI.
 */
export const agentActions = pgTable(
  'agent_actions',
  {
    id: id(),
    schoolId: schoolId(),
    owner: text('owner').notNull(),
    staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    /** Resolved and checked: ids, not names, so confirming runs exactly what was shown. */
    params: jsonb('params').$type<Record<string, unknown>>().notNull(),
    /** What the confirm card showed. */
    preview: jsonb('preview').$type<{ lines: string[]; warnings: string[]; count: number; confirmLabel?: string; href?: string }>().notNull(),
    /** ai: Claude proposed it; offline: practice mode read it from the message or file. */
    source: text('source').notNull(),
    fileId: uuid('file_id').references(() => agentFiles.id, { onDelete: 'set null' }),
    status: agentActionStatus('status').notNull().default('proposed'),
    result: jsonb('result').$type<Record<string, unknown>>(),
    error: text('error'),
    createdAt: createdAt(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [index('agent_actions_recent').on(t.schoolId, t.createdAt), index('agent_actions_owner').on(t.schoolId, t.owner)],
);

// ---------------------------------------------------------------- Platform: plans, partners, shared question bank

/** A LearnPeak price plan. Prices are per student per term and editable by the super admin. */
export const plans = pgTable('plans', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  priceKobo: integer('price_kobo').notNull(),
  /** Most students the plan allows; null means no limit. */
  studentLimit: integer('student_limit'),
  /** What the plan includes, one line each, shown on the pricing page. */
  features: jsonb('features').$type<string[]>().notNull(),
  /** Feature keys this plan unlocks (see core PLAN_FEATURES). */
  modules: jsonb('modules').$type<string[]>().notNull(),
  highlighted: boolean('highlighted').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A reseller or agent who signs schools up for a commission. Applications arrive with status 'applied'. */
export const partners = pgTable('partners', {
  id: id(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  company: text('company'),
  city: text('city'),
  /** Referral code schools enter when they register (or ?ref= on the sign-up link). */
  code: text('code').notNull().unique(),
  /** Share of a referred school's subscription in its first year, in percent. */
  commissionPct: integer('commission_pct').notNull().default(30),
  status: text('status').notNull().default('applied'),
  createdAt: createdAt(),
});

/** LearnPeak's shared question bank. Schools copy questions into their own bank for CBT and exam prep. */
export const bankQuestions = pgTable(
  'bank_questions',
  {
    id: id(),
    subject: text('subject').notNull(),
    exam: examTag('exam').notNull(),
    sectionKind: sectionKind('section_kind'),
    topic: text('topic').notNull(),
    body: text('body').notNull(),
    options: jsonb('options').$type<QuestionOption[]>().notNull(),
    answer: text('answer').notNull(),
    explanation: text('explanation'),
    year: integer('year'),
    createdAt: createdAt(),
  },
  (t) => [index('bank_questions_subject').on(t.subject, t.exam)],
);

/** A bill from LearnPeak to a school for one term of its plan. Paid online with Paystack. */
export const subscriptionInvoices = pgTable(
  'subscription_invoices',
  {
    id: id(),
    schoolId: schoolId(),
    planKey: text('plan_key').notNull(),
    periodLabel: text('period_label').notNull(),
    students: integer('students').notNull(),
    amountKobo: integer('amount_kobo').notNull(),
    status: text('status').notNull().default('pending'),
    reference: text('reference').notNull().unique(),
    coversUntil: date('covers_until').notNull(),
    partnerId: uuid('partner_id').references(() => partners.id, { onDelete: 'set null' }),
    commissionKobo: integer('commission_kobo').notNull().default(0),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('subscription_invoices_school').on(t.schoolId, t.createdAt)],
);

// ---------------------------------------------------------------- Result-checker scratch cards

/** A printed result-checker card: serial + PIN. Locks to the first student who uses it. */
export const resultPins = pgTable(
  'result_pins',
  {
    id: id(),
    schoolId: schoolId(),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    batch: text('batch').notNull(),
    serial: text('serial').notNull(),
    pin: text('pin').notNull(),
    usesLeft: integer('uses_left').notNull().default(5),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    sold: boolean('sold').notNull().default(false),
    firstUsedAt: timestamp('first_used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('result_pin_serial').on(t.schoolId, t.serial), uniqueIndex('result_pin_pin').on(t.schoolId, t.pin), index('result_pins_batch').on(t.schoolId, t.batch)],
);

// ---------------------------------------------------------------- Timetable

/** The school day's periods (bell times). Breaks have no subject. */
export const timetablePeriods = pgTable('timetable_periods', {
  id: id(),
  schoolId: schoolId(),
  label: text('label').notNull(),
  startsAt: text('starts_at').notNull(),
  endsAt: text('ends_at').notNull(),
  isBreak: boolean('is_break').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});

/** One subject in one period on one weekday (1 = Monday) for a class. */
export const timetableSlots = pgTable(
  'timetable_slots',
  {
    id: id(),
    schoolId: schoolId(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    day: integer('day').notNull(),
    periodId: uuid('period_id')
      .notNull()
      .references(() => timetablePeriods.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    teacherId: uuid('teacher_id').references(() => staff.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('timetable_slot_cell').on(t.classId, t.day, t.periodId), index('timetable_slots_teacher').on(t.teacherId, t.day, t.periodId)],
);

// ---------------------------------------------------------------- Bookkeeping and payroll

/** Money in or out that is not a fee payment (fee payments are counted from `payments`). */
export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: id(),
    schoolId: schoolId(),
    kind: text('kind').notNull(),
    category: text('category').notNull(),
    amountKobo: integer('amount_kobo').notNull(),
    occurredOn: date('occurred_on').notNull(),
    description: text('description'),
    method: text('method'),
    reference: text('reference'),
    source: text('source').notNull().default('manual'),
    payrollRunId: uuid('payroll_run_id'),
    createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('ledger_entries_date').on(t.schoolId, t.occurredOn)],
);

export interface PayLine {
  name: string;
  amountKobo: number;
}

/** A staff member's monthly pay: base salary plus allowances, less deductions. */
export const staffPay = pgTable(
  'staff_pay',
  {
    id: id(),
    schoolId: schoolId(),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    baseKobo: integer('base_kobo').notNull().default(0),
    allowances: jsonb('allowances').$type<PayLine[]>().notNull().default([]),
    deductions: jsonb('deductions').$type<PayLine[]>().notNull().default([]),
    bankName: text('bank_name'),
    accountNumber: text('account_number'),
    accountName: text('account_name'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('staff_pay_staff').on(t.staffId)],
);

export const payrollRuns = pgTable(
  'payroll_runs',
  {
    id: id(),
    schoolId: schoolId(),
    month: text('month').notNull(),
    status: text('status').notNull().default('draft'),
    grossKobo: integer('gross_kobo').notNull().default(0),
    netKobo: integer('net_kobo').notNull().default(0),
    createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('payroll_run_month').on(t.schoolId, t.month)],
);

export const payslips = pgTable(
  'payslips',
  {
    id: id(),
    schoolId: schoolId(),
    runId: uuid('run_id')
      .notNull()
      .references(() => payrollRuns.id, { onDelete: 'cascade' }),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    baseKobo: integer('base_kobo').notNull(),
    allowances: jsonb('allowances').$type<PayLine[]>().notNull(),
    deductions: jsonb('deductions').$type<PayLine[]>().notNull(),
    grossKobo: integer('gross_kobo').notNull(),
    netKobo: integer('net_kobo').notNull(),
  },
  (t) => [uniqueIndex('payslip_run_staff').on(t.runId, t.staffId)],
);

// ---------------------------------------------------------------- Recruitment and staff clock-in

export const jobOpenings = pgTable('job_openings', {
  id: id(),
  schoolId: schoolId(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  employmentType: text('employment_type').notNull().default('Full time'),
  closesOn: date('closes_on'),
  status: text('status').notNull().default('open'),
  createdAt: createdAt(),
});

export const jobApplications = pgTable(
  'job_applications',
  {
    id: id(),
    schoolId: schoolId(),
    openingId: uuid('opening_id')
      .notNull()
      .references(() => jobOpenings.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    coverNote: text('cover_note'),
    cvFileName: text('cv_file_name'),
    cvMimeType: text('cv_mime_type'),
    cvData: bytea('cv_data'),
    status: text('status').notNull().default('new'),
    createdAt: createdAt(),
  },
  (t) => [index('job_applications_opening').on(t.openingId, t.createdAt)],
);

/** Staff sign in and out for the day from their phone. */
export const staffClock = pgTable(
  'staff_clock',
  {
    id: id(),
    schoolId: schoolId(),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    clockIn: timestamp('clock_in', { withTimezone: true }).notNull(),
    clockOut: timestamp('clock_out', { withTimezone: true }),
  },
  (t) => [uniqueIndex('staff_clock_day').on(t.staffId, t.date)],
);

// ---------------------------------------------------------------- Hostel, library, transport

export const hostels = pgTable('hostels', {
  id: id(),
  schoolId: schoolId(),
  name: text('name').notNull(),
  gender: text('gender').notNull().default('mixed'),
  warden: text('warden'),
  wardenPhone: text('warden_phone'),
});

export const hostelRooms = pgTable('hostel_rooms', {
  id: id(),
  schoolId: schoolId(),
  hostelId: uuid('hostel_id')
    .notNull()
    .references(() => hostels.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  capacity: integer('capacity').notNull(),
});

export const hostelAllocations = pgTable(
  'hostel_allocations',
  {
    id: id(),
    schoolId: schoolId(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => hostelRooms.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    bed: text('bed'),
    allocatedAt: timestamp('allocated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('hostel_allocation_student').on(t.studentId)],
);

export const libraryBooks = pgTable('library_books', {
  id: id(),
  schoolId: schoolId(),
  title: text('title').notNull(),
  author: text('author'),
  isbn: text('isbn'),
  category: text('category'),
  shelf: text('shelf'),
  copies: integer('copies').notNull().default(1),
  createdAt: createdAt(),
});

/** A borrowing: requested by a student, then lent out and returned. Staff can borrow too. */
export const libraryLoans = pgTable(
  'library_loans',
  {
    id: id(),
    schoolId: schoolId(),
    bookId: uuid('book_id')
      .notNull()
      .references(() => libraryBooks.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'cascade' }),
    staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    borrowedOn: date('borrowed_on'),
    dueOn: date('due_on'),
    returnedOn: date('returned_on'),
  },
  (t) => [index('library_loans_book').on(t.bookId, t.status)],
);

export const transportRoutes = pgTable('transport_routes', {
  id: id(),
  schoolId: schoolId(),
  name: text('name').notNull(),
  vehicle: text('vehicle'),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  capacity: integer('capacity').notNull().default(18),
  feeKobo: integer('fee_kobo').notNull().default(0),
  stops: jsonb('stops').$type<string[]>().notNull().default([]),
  pickupTime: text('pickup_time'),
});

export const transportAssignments = pgTable(
  'transport_assignments',
  {
    id: id(),
    schoolId: schoolId(),
    routeId: uuid('route_id')
      .notNull()
      .references(() => transportRoutes.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    stop: text('stop'),
  },
  (t) => [uniqueIndex('transport_assignment_student').on(t.studentId)],
);

// ---------------------------------------------------------------- Lessons and points

/** A video, audio or written lesson for a subject. Videos and audio are links (YouTube, Google Drive and so on). */
export const lessons = pgTable(
  'lessons',
  {
    id: id(),
    schoolId: schoolId(),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    /** Only this class sees it; null means every class that takes the subject. */
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind').notNull(),
    url: text('url'),
    body: text('body'),
    minutes: integer('minutes'),
    published: boolean('published').notNull().default(true),
    createdBy: uuid('created_by').references(() => staff.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('lessons_subject').on(t.subjectId, t.createdAt)],
);

/** Points a student earned for learning: one row per finished lesson, CBT test or practice. */
export const studentPoints = pgTable(
  'student_points',
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    refId: text('ref_id').notNull(),
    points: integer('points').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('student_points_once').on(t.studentId, t.source, t.refId), index('student_points_student').on(t.studentId, t.createdAt)],
);

// ---------------------------------------------------------------- NDPA consent and data requests

/** A record of consent under the Nigeria Data Protection Act 2023: who agreed to what, and when. */
export const consents = pgTable(
  'consents',
  {
    id: id(),
    schoolId: schoolId(),
    subjectType: text('subject_type').notNull(),
    subjectId: uuid('subject_id').notNull(),
    purpose: text('purpose').notNull(),
    version: text('version').notNull(),
    granted: boolean('granted').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('consents_subject').on(t.subjectType, t.subjectId, t.purpose)],
);

/** A parent asking for a copy of their family's data, a correction, or deletion. */
export const dataRequests = pgTable('data_requests', {
  id: id(),
  schoolId: schoolId(),
  guardianId: uuid('guardian_id')
    .notNull()
    .references(() => guardians.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  details: text('details'),
  status: text('status').notNull().default('open'),
  response: text('response'),
  createdAt: createdAt(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
});
