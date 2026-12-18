-- 2026-12-17 ("admin bade kono seller legal name update korle admin email
-- and notifications pabe"): every time a seller (not an admin) changes their
-- legal name, a row is logged here. The admin notification bell lists them,
-- and the seller-side server actions email support@.
create table if not exists public.legal_name_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  old_name text,
  new_name text,
  created_at timestamptz not null default now()
);
create index if not exists legal_name_changes_created_idx on public.legal_name_changes (created_at desc);

alter table public.legal_name_changes enable row level security;
-- No policies: only the service role (admin notification bell) reads it.
revoke all on public.legal_name_changes from anon, authenticated;
grant select, insert, update, delete on public.legal_name_changes to service_role;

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
  end if;
  return new;
end;
$function$;

drop trigger if exists profiles_log_legal_name_change_trg on public.profiles;
create trigger profiles_log_legal_name_change_trg
  after update of legal_name on public.profiles
  for each row execute function public.log_legal_name_change();

-- Guard: a verified seller can't change their legal name on their own
-- (it's what payouts are matched against). Changing it is only possible
-- together with a new submission for review (status -> pending), or by an
-- admin.
create or replace function public.profiles_guard_self_update()
 returns trigger
 language plpgsql
as $function$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  new.role := old.role;
  new.is_verified := old.is_verified;
  new.payout_verified := old.payout_verified;
  new.payout_verified_at := old.payout_verified_at;
  new.is_active := old.is_active;
  new.total_purchases := old.total_purchases;
  new.total_sales := old.total_sales;
  new.created_at := old.created_at;
  new.seller_slug := old.seller_slug;
  new.verification_rejection_reason := old.verification_rejection_reason;
  new.verification_rejection_reasons := old.verification_rejection_reasons;
  new.verification_resubmit_allowed := old.verification_resubmit_allowed;
  new.verification_resubmit_scope := old.verification_resubmit_scope;

  if new.verification_status is distinct from old.verification_status
     and (new.verification_status <> 'pending'
          or (old.verification_status = 'rejected' and not old.verification_resubmit_allowed)) then
    new.verification_status := old.verification_status;
    new.verification_method := old.verification_method;
    new.verification_document_paths := old.verification_document_paths;
    new.verification_submitted_at := old.verification_submitted_at;
  end if;

  if old.verification_status = 'verified' and new.verification_status = 'verified' then
    new.legal_name := old.legal_name;
  end if;

  return new;
end;
$function$;
