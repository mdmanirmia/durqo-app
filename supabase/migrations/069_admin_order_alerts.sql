-- Nov 28, 2026 ("jokhon keu kono site buy korte jabe but kinbena, awaiting
-- payment or payment cancel korbe oi gulo notification support@durqo.com e
-- email kore diba"): admin emails for checkouts that don't turn into a sale.
-- The rules live in src/lib/order-alerts.ts; this table records which
-- alerts were sent (one per order per kind) and pg_cron runs the check
-- every 10 minutes through /api/hooks/order-alerts.

create table if not exists public.admin_order_alerts (
  order_id uuid not null references public.orders (id) on delete cascade,
  kind text not null check (kind in ('unpaid', 'cancelled')),
  sent_at timestamptz not null default now(),
  primary key (order_id, kind)
);

alter table public.admin_order_alerts enable row level security;
-- No policies: only the service-role client (the hook route) touches it.
revoke all on public.admin_order_alerts from anon, authenticated;
grant select, insert, update, delete on public.admin_order_alerts to service_role;

-- Orders that were already unpaid or cancelled before this went live count
-- as alerted, so switching it on doesn't send a pile of old emails.
insert into public.admin_order_alerts (order_id, kind)
select id, case when status = 'cancelled' then 'cancelled' else 'unpaid' end
from public.orders
where status in ('awaiting_payment', 'cancelled')
on conflict do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'durqo-order-alerts';

select cron.schedule(
  'durqo-order-alerts',
  '*/10 * * * *',
  $$select net.http_post(
      url := 'https://www.durqo.com/api/hooks/order-alerts',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );$$
);
