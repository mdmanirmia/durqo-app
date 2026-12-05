-- Dec 5, 2026 ("profile link ta update kora dorkar generally seller er name e
-- url thake ei rkom hijibiji nah"): public seller profiles move from
-- /seller/<uuid> to a readable /seller/<name-slug> (e.g. /seller/najla-tahseen).
-- Old UUID links keep working: the page redirects them to the slug.
--
-- The slug is set once, when the profile row is created, and never changes
-- afterwards (renaming an account keeps the same link, so shared links never
-- break). A user's own session cannot set or change it: the insert trigger
-- always computes it, and profiles_guard_self_update() locks it on update.

alter table public.profiles add column if not exists seller_slug text;

create or replace function public.make_seller_slug(p_name text, p_id uuid)
returns text
language plpgsql
as $$
declare
  base text;
  cand text;
  n int := 1;
begin
  base := lower(coalesce(p_name, ''));
  base := translate(base,
    'àáâãäåāçćčèéêëēěìíîïīñńòóôõöøōùúûüūýÿžźżšśß',
    'aaaaaaacccceeeeeeiiiiinnooooooouuuuuyyzzzsss');
  base := regexp_replace(base, '[^a-z0-9]+', '-', 'g');
  base := btrim(left(btrim(base, '-'), 60), '-');
  if base = '' then
    -- A name with no Latin letters (e.g. written in Bangla script).
    base := 'seller-' || left(replace(p_id::text, '-', ''), 6);
  end if;

  cand := base;
  while exists (select 1 from public.profiles where seller_slug = cand and id <> p_id) loop
    n := n + 1;
    cand := base || '-' || n;
  end loop;
  return cand;
end;
$$;

create or replace function public.profiles_set_seller_slug()
returns trigger
language plpgsql
as $$
begin
  new.seller_slug := public.make_seller_slug(new.full_name, new.id);
  return new;
end;
$$;

drop trigger if exists profiles_set_seller_slug_trg on public.profiles;
create trigger profiles_set_seller_slug_trg
  before insert on public.profiles
  for each row execute function public.profiles_set_seller_slug();

-- Backfill, oldest account first, so the earliest member with a given name
-- gets the plain slug and later ones get -2, -3. Runs as service_role so
-- profiles_guard_self_update() lets the write through.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare
  r record;
begin
  for r in select id, full_name from public.profiles where seller_slug is null order by created_at, id loop
    update public.profiles set seller_slug = public.make_seller_slug(r.full_name, r.id) where id = r.id;
  end loop;
end;
$$;

create unique index if not exists profiles_seller_slug_key on public.profiles (seller_slug);

-- Lock the slug against a user's own session (same as role, is_verified...).
do $$
declare
  v_def text;
  v_old text := '  new.created_at := old.created_at;';
  v_new text := '  new.created_at := old.created_at;
  new.seller_slug := old.seller_slug;';
begin
  select pg_get_functiondef('public.profiles_guard_self_update'::regproc) into v_def;
  if position('new.seller_slug := old.seller_slug' in v_def) > 0 then
    return;
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'profiles_guard_self_update changed; update this migration';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$$;
