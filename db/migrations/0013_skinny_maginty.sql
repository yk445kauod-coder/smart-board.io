CREATE TABLE "org_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "org_profiles" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"role" text DEFAULT 'teacher' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"grades" text DEFAULT '' NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"skipped" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "org_profiles_role_check" CHECK ("org_profiles"."role" in ('teacher','center','student'))
);
--> statement-breakpoint
CREATE TABLE "org_subjects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_classes" ADD CONSTRAINT "org_classes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_profiles" ADD CONSTRAINT "org_profiles_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_subjects" ADD CONSTRAINT "org_subjects_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "org_classes_org_name_uq" ON "org_classes" USING btree ("org_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "org_subjects_org_name_uq" ON "org_subjects" USING btree ("org_id","name");