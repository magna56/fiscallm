-- FiscaLLM funnel baseline: signups and activated apps.
-- Run in the Supabase SQL editor (or psql "$DATABASE_URL" -f scripts/funnel.sql).
-- Set the owner emails to leave out (your own test apps) on the first line.
-- Activated app = sent at least one AI event AND has a revenue source
-- (RevenueCat or Stripe events, or subscribers from an import or CSV).

with me as (select id from auth.users where email in ('theaicommit@gmail.com')),
real_apps as (select id from apps where owner_id not in (select id from me)),
ev as (select distinct app_id from ai_events where app_id in (select id from real_apps)),
rev as (
  select app_id from rc_events where app_id in (select id from real_apps)
  union
  select app_id from subscribers where app_id in (select id from real_apps)
)
select
  (select count(*) from profiles where user_id not in (select id from me)) as signups,
  (select count(*) from profiles where user_id not in (select id from me) and created_at > now() - interval '7 days') as signups_7d,
  (select count(*) from real_apps) as apps,
  (select count(*) from ev) as apps_with_events,
  (select count(distinct app_id) from rev) as apps_with_revenue,
  (select count(*) from ev where app_id in (select app_id from rev)) as activated_apps;
