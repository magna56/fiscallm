CREATE TABLE "manual_plans" (
	"app_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"plan" text NOT NULL,
	"expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manual_plans_app_id_user_id_pk" PRIMARY KEY("app_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "manual_plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "model_price_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"provider" text DEFAULT 'self-hosted' NOT NULL,
	"model" text NOT NULL,
	"input_per_mtok" numeric(18, 8) NOT NULL,
	"output_per_mtok" numeric(18, 8) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "model_price_overrides" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "manual_plans" ADD CONSTRAINT "manual_plans_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_price_overrides" ADD CONSTRAINT "model_price_overrides_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "model_price_overrides_app_provider_model" ON "model_price_overrides" USING btree ("app_id","provider","model");