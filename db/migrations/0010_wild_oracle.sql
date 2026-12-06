CREATE TABLE "user_consents" (
	"user_id" text PRIMARY KEY NOT NULL,
	"age_band" text NOT NULL,
	"guardian_consent" boolean DEFAULT false NOT NULL,
	"guardian_email" text,
	"legal_version" text DEFAULT '2026-11-27' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_consents_age_check" CHECK ("user_consents"."age_band" in ('adult','minor'))
);
