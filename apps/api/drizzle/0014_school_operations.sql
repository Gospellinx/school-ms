-- Platform: price plans, partners (resellers) and the shared question bank. No school_id, no row-level security.
CREATE TABLE "plans" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"price_kobo" integer NOT NULL,
	"student_limit" integer,
	"features" jsonb NOT NULL,
	"modules" jsonb NOT NULL,
	"highlighted" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"phone" text NOT NULL,
	"company" text,
	"city" text,
	"code" text NOT NULL UNIQUE,
	"commission_pct" integer DEFAULT 30 NOT NULL,
	"status" text DEFAULT 'applied' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" text NOT NULL,
	"exam" "exam_tag" NOT NULL,
	"section_kind" "section_kind",
	"topic" text NOT NULL,
	"body" text NOT NULL,
	"options" jsonb NOT NULL,
	"answer" text NOT NULL,
	"explanation" text,
	"year" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_key" text DEFAULT 'trial' NOT NULL;
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "trial_ends_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "paid_until" date;
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "partner_id" uuid REFERENCES "partners"("id") ON DELETE set null;
--> statement-breakpoint
CREATE TABLE "subscription_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"plan_key" text NOT NULL,
	"period_label" text NOT NULL,
	"students" integer NOT NULL,
	"amount_kobo" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reference" text NOT NULL UNIQUE,
	"covers_until" date NOT NULL,
	"partner_id" uuid REFERENCES "partners"("id") ON DELETE set null,
	"commission_kobo" integer DEFAULT 0 NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "result_pins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"term_id" uuid NOT NULL REFERENCES "terms"("id") ON DELETE cascade,
	"batch" text NOT NULL,
	"serial" text NOT NULL,
	"pin" text NOT NULL,
	"uses_left" integer DEFAULT 5 NOT NULL,
	"student_id" uuid REFERENCES "students"("id") ON DELETE set null,
	"sold" boolean DEFAULT false NOT NULL,
	"first_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timetable_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"label" text NOT NULL,
	"starts_at" text NOT NULL,
	"ends_at" text NOT NULL,
	"is_break" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timetable_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"class_id" uuid NOT NULL REFERENCES "classes"("id") ON DELETE cascade,
	"day" integer NOT NULL,
	"period_id" uuid NOT NULL REFERENCES "timetable_periods"("id") ON DELETE cascade,
	"subject_id" uuid NOT NULL REFERENCES "subjects"("id") ON DELETE cascade,
	"teacher_id" uuid REFERENCES "staff"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"kind" text NOT NULL,
	"category" text NOT NULL,
	"amount_kobo" integer NOT NULL,
	"occurred_on" date NOT NULL,
	"description" text,
	"method" text,
	"reference" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"payroll_run_id" uuid,
	"created_by" uuid REFERENCES "staff"("id") ON DELETE set null,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_pay" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"staff_id" uuid NOT NULL REFERENCES "staff"("id") ON DELETE cascade,
	"base_kobo" integer DEFAULT 0 NOT NULL,
	"allowances" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"deductions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bank_name" text,
	"account_number" text,
	"account_name" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payroll_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"month" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"gross_kobo" integer DEFAULT 0 NOT NULL,
	"net_kobo" integer DEFAULT 0 NOT NULL,
	"created_by" uuid REFERENCES "staff"("id") ON DELETE set null,
	"approved_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"run_id" uuid NOT NULL REFERENCES "payroll_runs"("id") ON DELETE cascade,
	"staff_id" uuid NOT NULL REFERENCES "staff"("id") ON DELETE cascade,
	"base_kobo" integer NOT NULL,
	"allowances" jsonb NOT NULL,
	"deductions" jsonb NOT NULL,
	"gross_kobo" integer NOT NULL,
	"net_kobo" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_openings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"employment_type" text DEFAULT 'Full time' NOT NULL,
	"closes_on" date,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"opening_id" uuid NOT NULL REFERENCES "job_openings"("id") ON DELETE cascade,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"cover_note" text,
	"cv_file_name" text,
	"cv_mime_type" text,
	"cv_data" bytea,
	"status" text DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_clock" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"staff_id" uuid NOT NULL REFERENCES "staff"("id") ON DELETE cascade,
	"date" date NOT NULL,
	"clock_in" timestamp with time zone NOT NULL,
	"clock_out" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "hostels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"gender" text DEFAULT 'mixed' NOT NULL,
	"warden" text,
	"warden_phone" text
);
--> statement-breakpoint
CREATE TABLE "hostel_rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"hostel_id" uuid NOT NULL REFERENCES "hostels"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"capacity" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hostel_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"room_id" uuid NOT NULL REFERENCES "hostel_rooms"("id") ON DELETE cascade,
	"student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE cascade,
	"bed" text,
	"allocated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"title" text NOT NULL,
	"author" text,
	"isbn" text,
	"category" text,
	"shelf" text,
	"copies" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"book_id" uuid NOT NULL REFERENCES "library_books"("id") ON DELETE cascade,
	"student_id" uuid REFERENCES "students"("id") ON DELETE cascade,
	"staff_id" uuid REFERENCES "staff"("id") ON DELETE cascade,
	"status" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"borrowed_on" date,
	"due_on" date,
	"returned_on" date
);
--> statement-breakpoint
CREATE TABLE "transport_routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"vehicle" text,
	"driver_name" text,
	"driver_phone" text,
	"capacity" integer DEFAULT 18 NOT NULL,
	"fee_kobo" integer DEFAULT 0 NOT NULL,
	"stops" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pickup_time" text
);
--> statement-breakpoint
CREATE TABLE "transport_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"route_id" uuid NOT NULL REFERENCES "transport_routes"("id") ON DELETE cascade,
	"student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE cascade,
	"stop" text
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"subject_id" uuid NOT NULL REFERENCES "subjects"("id") ON DELETE cascade,
	"class_id" uuid REFERENCES "classes"("id") ON DELETE cascade,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"url" text,
	"body" text,
	"minutes" integer,
	"published" boolean DEFAULT true NOT NULL,
	"created_by" uuid REFERENCES "staff"("id") ON DELETE set null,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"student_id" uuid NOT NULL REFERENCES "students"("id") ON DELETE cascade,
	"source" text NOT NULL,
	"ref_id" text NOT NULL,
	"points" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"version" text NOT NULL,
	"granted" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
	"guardian_id" uuid NOT NULL REFERENCES "guardians"("id") ON DELETE cascade,
	"kind" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'open' NOT NULL,
	"response" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "result_pin_serial" ON "result_pins" ("school_id","serial");
--> statement-breakpoint
CREATE UNIQUE INDEX "result_pin_pin" ON "result_pins" ("school_id","pin");
--> statement-breakpoint
CREATE INDEX "result_pins_batch" ON "result_pins" ("school_id","batch");
--> statement-breakpoint
CREATE UNIQUE INDEX "timetable_slot_cell" ON "timetable_slots" ("class_id","day","period_id");
--> statement-breakpoint
CREATE INDEX "timetable_slots_teacher" ON "timetable_slots" ("teacher_id","day","period_id");
--> statement-breakpoint
CREATE INDEX "ledger_entries_date" ON "ledger_entries" ("school_id","occurred_on");
--> statement-breakpoint
CREATE UNIQUE INDEX "staff_pay_staff" ON "staff_pay" ("staff_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_run_month" ON "payroll_runs" ("school_id","month");
--> statement-breakpoint
CREATE UNIQUE INDEX "payslip_run_staff" ON "payslips" ("run_id","staff_id");
--> statement-breakpoint
CREATE INDEX "job_applications_opening" ON "job_applications" ("opening_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "staff_clock_day" ON "staff_clock" ("staff_id","date");
--> statement-breakpoint
CREATE UNIQUE INDEX "hostel_allocation_student" ON "hostel_allocations" ("student_id");
--> statement-breakpoint
CREATE INDEX "library_loans_book" ON "library_loans" ("book_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX "transport_assignment_student" ON "transport_assignments" ("student_id");
--> statement-breakpoint
CREATE INDEX "lessons_subject" ON "lessons" ("subject_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "student_points_once" ON "student_points" ("student_id","source","ref_id");
--> statement-breakpoint
CREATE INDEX "student_points_student" ON "student_points" ("student_id","created_at");
--> statement-breakpoint
CREATE INDEX "consents_subject" ON "consents" ("subject_type","subject_id","purpose");
--> statement-breakpoint
CREATE INDEX "subscription_invoices_school" ON "subscription_invoices" ("school_id","created_at");
--> statement-breakpoint
CREATE INDEX "bank_questions_subject" ON "bank_questions" ("subject","exam");
--> statement-breakpoint
ALTER TABLE "result_pins" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "result_pins" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "result_pins_tenant_isolation" ON "result_pins" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "timetable_periods" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "timetable_periods" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "timetable_periods_tenant_isolation" ON "timetable_periods" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "timetable_slots" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "timetable_slots" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "timetable_slots_tenant_isolation" ON "timetable_slots" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "ledger_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ledger_entries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "ledger_entries_tenant_isolation" ON "ledger_entries" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "staff_pay" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "staff_pay" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "staff_pay_tenant_isolation" ON "staff_pay" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "payroll_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "payroll_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "payroll_runs_tenant_isolation" ON "payroll_runs" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "payslips" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "payslips" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "payslips_tenant_isolation" ON "payslips" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "job_openings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "job_openings" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "job_openings_tenant_isolation" ON "job_openings" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "job_applications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "job_applications" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "job_applications_tenant_isolation" ON "job_applications" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "staff_clock" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "staff_clock" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "staff_clock_tenant_isolation" ON "staff_clock" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "hostels" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "hostels" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "hostels_tenant_isolation" ON "hostels" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "hostel_rooms" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "hostel_rooms" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "hostel_rooms_tenant_isolation" ON "hostel_rooms" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "hostel_allocations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "hostel_allocations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "hostel_allocations_tenant_isolation" ON "hostel_allocations" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "library_books" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "library_books" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "library_books_tenant_isolation" ON "library_books" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "library_loans" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "library_loans" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "library_loans_tenant_isolation" ON "library_loans" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "transport_routes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "transport_routes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "transport_routes_tenant_isolation" ON "transport_routes" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "transport_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "transport_assignments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "transport_assignments_tenant_isolation" ON "transport_assignments" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "lessons" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lessons" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lessons_tenant_isolation" ON "lessons" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "student_points" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "student_points" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "student_points_tenant_isolation" ON "student_points" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "consents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "consents" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "consents_tenant_isolation" ON "consents" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "data_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "data_requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "data_requests_tenant_isolation" ON "data_requests" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
-- The super admin reads every school's subscription bills on the owner connection, so RLS is on but not forced (as pay_links).
ALTER TABLE "subscription_invoices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "subscription_invoices_tenant_isolation" ON "subscription_invoices" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "result_pins", "timetable_periods", "timetable_slots", "ledger_entries", "staff_pay", "payroll_runs", "payslips", "job_openings", "job_applications", "staff_clock", "hostels", "hostel_rooms", "hostel_allocations", "library_books", "library_loans", "transport_routes", "transport_assignments", "lessons", "student_points", "consents", "data_requests", "subscription_invoices" TO school_app;
--> statement-breakpoint
GRANT SELECT ON "plans", "bank_questions" TO school_app;
--> statement-breakpoint
-- Starting prices (naira per student per term). The super admin can change them on the Billing page.
INSERT INTO "plans" ("key","name","price_kobo","student_limit","features","modules","highlighted","sort_order") VALUES
('free','Free',0,50,'["Up to 50 students","Results, broadsheets and report cards","Attendance and parent portal","School website and online admissions","Timetables"]'::jsonb,'["core"]'::jsonb,false,1),
('standard','Standard',50000,null,'["Unlimited students","Everything in Free","Fees with Paystack, pay links and instalments","CBT tests and the shared question bank","SMS, WhatsApp and email alerts","Scratch cards and ID cards","Bookkeeping, payroll and recruitment","Hostel, library and transport"]'::jsonb,'["core","fees","cbt","messaging","operations"]'::jsonb,false,2),
('plus','Plus',90000,null,'["Everything in Standard","AI tutor and WAEC, NECO, JAMB, BECE prep","Exam forecast and live monitor","Teacher AI assistant and snap-to-score","LearnPeak AI in every portal","Fee recovery autopilot and weekly parent reports","Video lessons, points and badges"]'::jsonb,'["core","fees","cbt","messaging","operations","ai","autopilot","learning"]'::jsonb,true,3);
