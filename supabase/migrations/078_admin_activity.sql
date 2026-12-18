-- 2026-12-17 ("notification ki ki kora hoiche oi gulo likha thakbe jeno ami
-- pore bujte pari"): a written history of what happened and who did it,
-- shown in the admin bell's History tab and on /dashboard/admin/activity.
create table if not exists public.admin_activity (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text,
  actor_role text not null default 'admin' check (actor_role in ('admin', 'seller', 'buyer', 'system')),
  kind text not null,
  subject_type text check (subject_type in ('listing', 'user', 'withdrawal', 'order')),
  subject_id uuid,
  subject_label text,
  title text not null,
  details text not null default '',
  link text
);
create index if not exists admin_activity_created_idx on public.admin_activity (created_at desc);

alter table public.admin_activity enable row level security;
-- No policies: written and read only with the service role (admin pages).
revoke all on public.admin_activity from anon, authenticated;
grant select, insert, update, delete on public.admin_activity to service_role;

-- Seller legal name changes are logged by the existing trigger (077); also
-- write them to the activity history.
create or replace function public.log_legal_name_change()
 returns trigger
 language plpgsql
 security definer
 set search_path = public
as $function$
begin
  if new.legal_name is distinct from old.legal_name and coalesce(auth.role(), '') <> 'service_role' then
    insert into public.legal_name_changes (user_id, old_name, new_name)
    values (new.id, old.legal_name, new.legal_name);
    insert into public.admin_activity (actor_id, actor_name, actor_role, kind, subject_type, subject_id, subject_label, title, details, link)
    values (
      new.id, new.full_name, 'seller', 'legal_name_changed_by_seller', 'user', new.id, new.full_name,
      coalesce(new.full_name, 'A seller') || ' changed their legal name',
      'From "' || coalesce(old.legal_name, '(none)') || '" to "' || coalesce(new.legal_name, '(none)') || '".',
      '/dashboard/admin/verification'
    );
  end if;
  return new;
end;
$function$;
