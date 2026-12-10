CREATE TYPE "public"."game_build_kind" AS ENUM('html', 'zip', 'link');--> statement-breakpoint
CREATE TYPE "public"."game_status" AS ENUM('draft', 'submitted', 'published');--> statement-breakpoint
CREATE TABLE "game_assets" (
	"version_id" uuid NOT NULL,
	"path" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"content_encoding" text,
	"size_bytes" integer NOT NULL,
	CONSTRAINT "game_assets_version_id_path_pk" PRIMARY KEY("version_id","path")
);
--> statement-breakpoint
CREATE TABLE "game_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"kind" "game_build_kind" NOT NULL,
	"entry_path" text,
	"external_url" text,
	"notes" text DEFAULT '' NOT NULL,
	"play_key" text NOT NULL,
	"total_bytes" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_versions_build" CHECK (("game_versions"."kind" = 'link' AND "game_versions"."external_url" IS NOT NULL) OR ("game_versions"."kind" <> 'link' AND "game_versions"."entry_path" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" "game_status" DEFAULT 'draft' NOT NULL,
	"final_version_id" uuid,
	"submitted_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game_assets" ADD CONSTRAINT "game_assets_version_id_game_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."game_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_final_version_id_game_versions_id_fk" FOREIGN KEY ("final_version_id") REFERENCES "public"."game_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "game_versions_number" ON "game_versions" USING btree ("game_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "game_versions_play_key" ON "game_versions" USING btree ("play_key");--> statement-breakpoint
CREATE UNIQUE INDEX "games_team" ON "games" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "games_event" ON "games" USING btree ("event_id","status");