CREATE TABLE "credit_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"delta" integer NOT NULL,
	"reason" text NOT NULL,
	"ref" text,
	"balance_after" integer,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_ledger_reason_check" CHECK (length("credit_ledger"."reason") between 1 and 80)
);
--> statement-breakpoint
CREATE TABLE "org_billing" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"plan_id" text DEFAULT 'free' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"credit_balance" integer,
	"seats" integer DEFAULT 1 NOT NULL,
	"period_start" timestamp with time zone DEFAULT now() NOT NULL,
	"period_end" timestamp with time zone,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "org_billing_status_check" CHECK ("org_billing"."status" in ('active','suspended')),
	CONSTRAINT "org_billing_seats_check" CHECK ("org_billing"."seats" >= 1),
	CONSTRAINT "org_billing_credit_check" CHECK ("org_billing"."credit_balance" is null or "org_billing"."credit_balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"max_seats" integer DEFAULT 1 NOT NULL,
	"ai_daily" integer DEFAULT 60 NOT NULL,
	"tts_daily" integer DEFAULT 0 NOT NULL,
	"pdf_daily" integer DEFAULT 0 NOT NULL,
	"storage_bytes" bigint DEFAULT 0 NOT NULL,
	"monthly_credits" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_price_check" CHECK ("plans"."price_cents" >= 0),
	CONSTRAINT "plans_seats_check" CHECK ("plans"."max_seats" >= 1),
	CONSTRAINT "plans_limits_check" CHECK ("plans"."ai_daily" >= 0 and "plans"."tts_daily" >= 0 and "plans"."pdf_daily" >= 0),
	CONSTRAINT "plans_storage_check" CHECK ("plans"."storage_bytes" >= 0),
	CONSTRAINT "plans_credits_check" CHECK ("plans"."monthly_credits" >= 0)
);
--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_billing" ADD CONSTRAINT "org_billing_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_billing" ADD CONSTRAINT "org_billing_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credit_ledger_org_created_idx" ON "credit_ledger" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "org_billing_plan_idx" ON "org_billing" USING btree ("plan_id");--> statement-breakpoint
INSERT INTO "plans" ("id","name","price_cents","currency","max_seats","ai_daily","tts_daily","pdf_daily","storage_bytes","monthly_credits","sort_order") VALUES
  ('free','مجاني',0,'USD',1,20,0,2,52428800,0,10),
  ('school','مدرسة',4900,'USD',30,300,50000,100,5368709120,5000,20),
  ('center','سنتر',9900,'USD',100,1000,200000,300,21474836480,20000,30),
  ('enterprise','مؤسسة',29900,'USD',500,5000,1000000,1000,107374182400,100000,40)
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
INSERT INTO "org_billing" ("org_id","plan_id") SELECT "id",'free' FROM "organizations" ON CONFLICT ("org_id") DO NOTHING;