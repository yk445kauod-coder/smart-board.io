CREATE TABLE "ai_provider_config" (
	"provider_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"model" text,
	"base_url" text,
	"priority" integer DEFAULT 100 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_provider_priority_check" CHECK ("ai_provider_config"."priority" >= 0 and "ai_provider_config"."priority" <= 999)
);
