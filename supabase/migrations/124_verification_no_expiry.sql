-- 124 (28 Dec 2026, owner): listing checks no longer expire and the Verified
-- badge never lapses with time. Buyers see when each check was done; sellers
-- get one optional reminder after 6 months (refresh_reminder_sent_at).
-- A check still ends when the seller changes key details or an admin ends it.

alter table public.listing_verifications add column if not exists refresh_reminder_sent_at timestamptz;

-- History stays locked. A live check may now change only its reminder
-- stamp (and lose its old end date); everything else is unchanged.
create or replace function public.listing_verifications_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status <> 'verified' then
    raise exception 'Ended verification records cannot be changed.';
  end if;
  if new.status = 'verified' then
    if (to_jsonb(new) - array['refresh_reminder_sent_at','expires_at']) <> (to_jsonb(old) - array['refresh_reminder_sent_at','expires_at'])
       or new.expires_at is not null then
      raise exception 'Only the end of a verification can be recorded.';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - array['status','ended_at','ended_reason']) <> (to_jsonb(old) - array['status','ended_at','ended_reason']) then
    raise exception 'Only the end of a verification can be recorded.';
  end if;
  new.ended_at := coalesce(new.ended_at, now());
  return new;
end;
$$;

-- One-time, owner decision: checks that ended only because time ran out come
-- back (the guard is paused for this statement only).
alter table public.listing_verifications disable trigger listing_verifications_guard;
update public.listing_verifications
   set status = 'verified', ended_at = null, ended_reason = null
 where status = 'expired' and ended_reason = 'Evidence period ended.';

update public.listing_verifications set expires_at = null where status = 'verified' and expires_at is not null;
alter table public.listing_verifications enable trigger listing_verifications_guard;

-- The daily job keeps refreshing badges but has nothing to expire any more.
create or replace function public.refresh_all_listing_verifications()
returns integer language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select id from public.listings loop
    if public.refresh_listing_verified(r.id) then n := n + 1; end if;
  end loop;
  return n;
end;
$$;

select public.refresh_all_listing_verifications();
