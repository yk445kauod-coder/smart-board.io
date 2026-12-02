CREATE TABLE "ai_platform_settings" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_quota_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"task" text NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"provider" text,
	"model" text,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_quota_reservations_status_check" CHECK ("ai_quota_reservations"."status" in ('reserved','success','error','released'))
);
--> statement-breakpoint
ALTER TABLE "ai_quota_reservations" ADD CONSTRAINT "ai_quota_reservations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_quota_org_created_idx" ON "ai_quota_reservations" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_quota_user_created_idx" ON "ai_quota_reservations" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_quota_status_created_idx" ON "ai_quota_reservations" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "ai_quota_expires_idx" ON "ai_quota_reservations" USING btree ("expires_at");