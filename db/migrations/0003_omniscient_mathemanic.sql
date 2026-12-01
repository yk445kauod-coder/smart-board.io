CREATE TABLE "storage_budget" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"used_bytes" bigint DEFAULT 0 NOT NULL,
	"reserved_bytes" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storage_budget_id_check" CHECK ("storage_budget"."id" = true),
	CONSTRAINT "storage_budget_used_nonnegative" CHECK ("storage_budget"."used_bytes" >= 0),
	CONSTRAINT "storage_budget_reserved_nonnegative" CHECK ("storage_budget"."reserved_bytes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "storage_usage" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"used_bytes" bigint DEFAULT 0 NOT NULL,
	"reserved_bytes" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storage_usage_used_nonnegative" CHECK ("storage_usage"."used_bytes" >= 0),
	CONSTRAINT "storage_usage_reserved_nonnegative" CHECK ("storage_usage"."reserved_bytes" >= 0)
);
--> statement-breakpoint
ALTER TABLE "storage_usage" ADD CONSTRAINT "storage_usage_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
