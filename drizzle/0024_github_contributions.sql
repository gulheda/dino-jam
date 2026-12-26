ALTER TABLE "github_snapshots" DROP COLUMN "followers";--> statement-breakpoint
ALTER TABLE "github_snapshots" ADD COLUMN "contributions_last_year" integer;--> statement-breakpoint
ALTER TABLE "github_snapshots" ADD COLUMN "active_days_last_year" integer;
