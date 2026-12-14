CREATE TYPE "public"."application_category" AS ENUM('programmer', 'designer');--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "motivation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "category" "application_category" DEFAULT 'programmer' NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "gpa_centi" integer;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "portfolio_url" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "experience" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "technologies" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "email_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "student_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "student_verified_by" uuid;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "programmer_quota" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "designer_quota" integer;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_verified_by_users_id_fk" FOREIGN KEY ("student_verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_event_category" ON "applications" USING btree ("event_id","category","status");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_gpa" CHECK ("applications"."gpa_centi" IS NULL OR "applications"."gpa_centi" BETWEEN 0 AND 400);