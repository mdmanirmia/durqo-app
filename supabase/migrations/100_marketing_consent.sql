-- 100: Step 1 (CASL), 26 Dec 2026. Record whether a person agreed to
-- marketing emails (new-listing alerts, "we miss you" emails) and when.
--
-- marketing_consent: true = said yes, false = said no or unsubscribed,
-- null = account made before this was asked (existing accounts).
-- Set at sign-up from the "Email me new listings" box (raw_user_meta_data
-- ->> 'marketing_consent'), later from Account settings or an unsubscribe
-- link (both through the server). Additive: existing rows stay null, the
-- live site's sign-up form does not send the key, so nothing changes there.

alter table public.profiles
  add column if not exists marketing_consent boolean,
  add column if not exists marketing_consent_at timestamptz,
  add column if not exists marketing_consent_source text;

do $$ begin
  alter table public.profiles add constraint profiles_marketing_consent_source_check
    check (marketing_consent_source is null or marketing_consent_source in ('signup', 'account_settings', 'unsubscribe_link'));
exception when duplicate_object then null; end $$;

-- Copy the sign-up choice into the new profile row. Separate from
-- handle_new_user() and never raises, so sign-up can't break because of it.
create or replace function public.profiles_marketing_consent_from_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  begin
    select u.raw_user_meta_data ->> 'marketing_consent' into v from auth.users u where u.id = new.id;
  exception when others then v := null;
  end;
  if v in ('true', 'false') then
    new.marketing_consent := (v = 'true');
    new.marketing_consent_at := now();
    new.marketing_consent_source := 'signup';
  else
    new.marketing_consent := null;
    new.marketing_consent_at := null;
    new.marketing_consent_source := null;
  end if;
  return new;
end $$;

drop trigger if exists profiles_marketing_consent_from_signup on public.profiles;
create trigger profiles_marketing_consent_from_signup
  before insert on public.profiles
  for each row execute function public.profiles_marketing_consent_from_signup();

-- A signed-in user can't change these columns directly with the public key;
-- the record (and its time and source) is written only by the server.
create or replace function public.guard_profile_marketing_consent()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') = 'authenticated'
     and (new.marketing_consent is distinct from old.marketing_consent
          or new.marketing_consent_at is distinct from old.marketing_consent_at
          or new.marketing_consent_source is distinct from old.marketing_consent_source) then
    raise exception 'Email preferences are changed from Account settings.';
  end if;
  return new;
end $$;

drop trigger if exists guard_profile_marketing_consent on public.profiles;
create trigger guard_profile_marketing_consent
  before update on public.profiles
  for each row execute function public.guard_profile_marketing_consent();

revoke all on function public.profiles_marketing_consent_from_signup() from public, anon, authenticated;
revoke all on function public.guard_profile_marketing_consent() from public, anon, authenticated;

-- Rollback:
--   drop trigger if exists guard_profile_marketing_consent on public.profiles;
--   drop trigger if exists profiles_marketing_consent_from_signup on public.profiles;
--   drop function if exists public.guard_profile_marketing_consent();
--   drop function if exists public.profiles_marketing_consent_from_signup();
--   alter table public.profiles drop column if exists marketing_consent_source,
--     drop column if exists marketing_consent_at, drop column if exists marketing_consent;
