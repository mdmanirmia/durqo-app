-- Dec 20, 2026 ("Canada NL time hobe"): Admin > Analytics counts days and
-- hours in Newfoundland time (America/St_Johns) instead of Bangladesh time.
do $$
declare f record;
begin
  for f in
    select p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('analytics_users', 'analytics_series', 'analytics_heatmap', 'analytics_returning')
  loop
    execute replace(pg_get_functiondef(f.oid), 'Asia/Dhaka', 'America/St_Johns');
  end loop;
end $$;

-- The daily summary goes out at 8am Newfoundland time. That is 11:30 or
-- 10:30 UTC depending on daylight saving, so the job runs hourly and the
-- site sends only in the 8 o'clock hour (once per day).
select cron.unschedule('durqo-analytics-daily-summary');
select cron.schedule(
  'durqo-analytics-daily-summary',
  '35 * * * *',
  $$select net.http_post(
      url := 'https://www.durqo.com/api/hooks/daily-summary',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );$$
);
