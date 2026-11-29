CREATE TYPE "public"."agent_file_kind" AS ENUM('image', 'pdf', 'document', 'spreadsheet', 'text', 'audio');--> statement-breakpoint
CREATE TYPE "public"."agent_action_status" AS ENUM('proposed', 'done', 'cancelled', 'failed');--> statement-breakpoint
CREATE TABLE "agent_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"owner" text NOT NULL,
	"kind" "agent_file_kind" NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" bytea NOT NULL,
	"text" text,
	"table" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"owner" text NOT NULL,
	"staff_id" uuid,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"params" jsonb NOT NULL,
	"preview" jsonb NOT NULL,
	"source" text NOT NULL,
	"file_id" uuid,
	"status" "agent_action_status" DEFAULT 'proposed' NOT NULL,
	"result" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "agent_files" ADD CONSTRAINT "agent_files_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_actions" ADD CONSTRAINT "agent_actions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_actions" ADD CONSTRAINT "agent_actions_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_actions" ADD CONSTRAINT "agent_actions_file_id_agent_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."agent_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_files_owner" ON "agent_files" USING btree ("school_id","owner","created_at");--> statement-breakpoint
CREATE INDEX "agent_actions_recent" ON "agent_actions" USING btree ("school_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_actions_owner" ON "agent_actions" USING btree ("school_id","owner");--> statement-breakpoint
-- Tenant isolation (same policy as 0001).
ALTER TABLE "agent_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "agent_files" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "agent_files_tenant_isolation" ON "agent_files" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "agent_actions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "agent_actions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "agent_actions_tenant_isolation" ON "agent_actions" USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid) WITH CHECK (school_id = nullif(current_setting('app.school_id', true), '')::uuid);--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO school_app;
