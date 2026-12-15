CREATE TYPE "public"."media_visibility" AS ENUM('public', 'event');--> statement-breakpoint
CREATE TABLE "media_people" (
	"media_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"tagged_by" uuid,
	CONSTRAINT "media_people_media_id_user_id_pk" PRIMARY KEY("media_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "media_teams" (
	"media_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	CONSTRAINT "media_teams_media_id_team_id_pk" PRIMARY KEY("media_id","team_id")
);
--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "visibility" "media_visibility" DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_people" ADD CONSTRAINT "media_people_media_id_media_items_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_people" ADD CONSTRAINT "media_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_people" ADD CONSTRAINT "media_people_tagged_by_users_id_fk" FOREIGN KEY ("tagged_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_teams" ADD CONSTRAINT "media_teams_media_id_media_items_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_teams" ADD CONSTRAINT "media_teams_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_people_user" ON "media_people" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "media_teams_team" ON "media_teams" USING btree ("team_id");