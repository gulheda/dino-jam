CREATE TYPE "public"."creative_kind" AS ENUM('concept', 'color', 'sentence');--> statement-breakpoint
CREATE TABLE "creative_draws" (
	"team_id" uuid NOT NULL,
	"input_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "creative_draws_team_id_input_id_pk" PRIMARY KEY("team_id","input_id")
);
--> statement-breakpoint
CREATE TABLE "creative_inputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "creative_kind" NOT NULL,
	"slot" integer NOT NULL,
	"value" text NOT NULL,
	"hidden_at" timestamp with time zone,
	"hidden_by" uuid,
	"hidden_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creative_inputs_slot_range" CHECK ("creative_inputs"."slot" BETWEEN 0 AND 9)
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "inputs_close_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "inputs_drawn_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "creative_draws" ADD CONSTRAINT "creative_draws_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_draws" ADD CONSTRAINT "creative_draws_input_id_creative_inputs_id_fk" FOREIGN KEY ("input_id") REFERENCES "public"."creative_inputs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_draws" ADD CONSTRAINT "creative_draws_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_hidden_by_users_id_fk" FOREIGN KEY ("hidden_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "creative_draws_position" ON "creative_draws" USING btree ("team_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "creative_inputs_slot" ON "creative_inputs" USING btree ("event_id","user_id","kind","slot");