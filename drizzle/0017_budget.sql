CREATE TYPE "public"."budget_kind" AS ENUM('income', 'expense');--> statement-breakpoint
CREATE TYPE "public"."inventory_category" AS ENUM('equipment', 'catering', 'prize', 'stationery', 'other');--> statement-breakpoint
CREATE TYPE "public"."inventory_status" AS ENUM('planned', 'ready', 'distributed');--> statement-breakpoint
CREATE TYPE "public"."meal_kind" AS ENUM('breakfast', 'lunch', 'dinner', 'snack');--> statement-breakpoint
CREATE TYPE "public"."sponsor_tier" AS ENUM('main', 'gold', 'silver', 'supporter');--> statement-breakpoint
CREATE TABLE "budget_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" "budget_kind" NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"amount_kurus" integer NOT NULL,
	"occurred_on" timestamp with time zone NOT NULL,
	"sponsor_id" uuid,
	"note" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_entries_amount" CHECK ("budget_entries"."amount_kurus" > 0)
);
--> statement-breakpoint
CREATE TABLE "catering_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"served_at" timestamp with time zone NOT NULL,
	"meal" "meal_kind" NOT NULL,
	"headcount" integer NOT NULL,
	"unit_cost_kurus" integer DEFAULT 0 NOT NULL,
	"supplier" text DEFAULT '' NOT NULL,
	"sponsor_id" uuid,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catering_plans_nums" CHECK ("catering_plans"."headcount" > 0 AND "catering_plans"."unit_cost_kurus" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" "inventory_category" NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit" text DEFAULT 'adet' NOT NULL,
	"unit_cost_kurus" integer,
	"sponsor_id" uuid,
	"responsible_id" uuid,
	"location" text DEFAULT '' NOT NULL,
	"status" "inventory_status" DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_items_qty" CHECK ("inventory_items"."quantity" >= 0 AND ("inventory_items"."unit_cost_kurus" IS NULL OR "inventory_items"."unit_cost_kurus" >= 0))
);
--> statement-breakpoint
CREATE TABLE "sponsors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"tier" "sponsor_tier" DEFAULT 'supporter' NOT NULL,
	"website_url" text,
	"cash_kurus" integer DEFAULT 0 NOT NULL,
	"in_kind" text DEFAULT '' NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sponsors_cash" CHECK ("sponsors"."cash_kurus" >= 0)
);
--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_sponsor_id_sponsors_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."sponsors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catering_plans" ADD CONSTRAINT "catering_plans_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catering_plans" ADD CONSTRAINT "catering_plans_sponsor_id_sponsors_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."sponsors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_sponsor_id_sponsors_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."sponsors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_responsible_id_users_id_fk" FOREIGN KEY ("responsible_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "budget_entries_event" ON "budget_entries" USING btree ("event_id","occurred_on");--> statement-breakpoint
CREATE INDEX "catering_plans_event" ON "catering_plans" USING btree ("event_id","served_at");--> statement-breakpoint
CREATE INDEX "inventory_items_event" ON "inventory_items" USING btree ("event_id","category");--> statement-breakpoint
CREATE UNIQUE INDEX "sponsors_event_name" ON "sponsors" USING btree ("event_id","name");