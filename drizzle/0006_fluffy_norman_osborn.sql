ALTER TABLE "workspace_apps" ADD COLUMN "generated_schema" jsonb;--> statement-breakpoint
ALTER TABLE "workspace_apps" ADD COLUMN "generated_functions" jsonb;--> statement-breakpoint
ALTER TABLE "workspace_apps" ADD COLUMN "translation_status" text DEFAULT 'not_started' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_apps" ADD COLUMN "translation_error" text;--> statement-breakpoint
ALTER TABLE "workspace_apps" ADD COLUMN "translated_at" timestamp;--> statement-breakpoint
CREATE INDEX "workspace_apps_translation_status_idx" ON "workspace_apps" USING btree ("translation_status");