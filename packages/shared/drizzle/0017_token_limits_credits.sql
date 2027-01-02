CREATE TABLE "credit_balances" (
	"app_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"bucket" text NOT NULL,
	"balance" numeric(18, 4) DEFAULT '0' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_balances_app_id_user_id_bucket_pk" PRIMARY KEY("app_id","user_id","bucket")
);
--> statement-breakpoint
ALTER TABLE "credit_balances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "credit_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"bucket" text NOT NULL,
	"delta" numeric(18, 4) NOT NULL,
	"reason" text NOT NULL,
	"source_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credit_ledger" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "credit_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"product_id" text NOT NULL,
	"credits" numeric(18, 4) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credit_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "credit_settings" (
	"app_id" uuid PRIMARY KEY NOT NULL,
	"tokens_per_credit" integer DEFAULT 1000 NOT NULL,
	"overflow" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credit_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "daily_user_cost" ADD COLUMN "tokens" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_limits" ADD COLUMN "max_tokens" bigint;--> statement-breakpoint
ALTER TABLE "credit_balances" ADD CONSTRAINT "credit_balances_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_products" ADD CONSTRAINT "credit_products_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_settings" ADD CONSTRAINT "credit_settings_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "credit_ledger_idem" ON "credit_ledger" USING btree ("app_id","reason","source_id","bucket");--> statement-breakpoint
CREATE INDEX "credit_ledger_app_user" ON "credit_ledger" USING btree ("app_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "credit_products_app_product" ON "credit_products" USING btree ("app_id","product_id");--> statement-breakpoint
-- Backfill token totals from raw events still retained (90 days); older
-- daily rows keep 0, which only understates "total" token limits.
UPDATE "daily_user_cost" d SET "tokens" = t.tokens
FROM (
  SELECT app_id, user_id, (ts AT TIME ZONE 'UTC')::date AS day,
         sum(coalesce(input_tokens,0) + coalesce(output_tokens,0)
           + coalesce(cached_tokens,0) + coalesce(cache_write_tokens,0)) AS tokens
  FROM "ai_events" GROUP BY 1, 2, 3
) t
WHERE d.app_id = t.app_id AND d.user_id = t.user_id AND d.day = t.day;
