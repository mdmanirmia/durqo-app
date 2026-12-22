-- Dec 21, 2026: "Refer & Earn" (owner: "durqo er success fee er 25% e
-- dibo", then "ok koro valo kore" to stage 1 of the plan: one referral
-- system built into every buyer and seller account, paid out through the
-- existing withdrawal system and payout methods).
--
-- Rules (the app side lives in src/lib/referrals.ts):
--   - Every account gets a referral link: durqo.com/?ref=<code>.
--   - A click is remembered for 90 days (cookie). An account created after
--     that click is linked to the referrer (referrals), never an existing
--     account, never the referrer themselves.
--   - For 2 years after joining, each sale the referred person makes, as
--     buyer or seller, earns the referrer 25% of Durqo's success fee
--     (referral_commissions). Each side of an order pays at most once.
--   - A commission is "pending" while the order is in progress, "payable"
--     once the order is completed (buyer approved), "void" if cancelled.
--   - Payable commissions are withdrawn with create_referral_withdrawal(),
--     which files a normal withdrawal_requests row (kind 'referral'), so the
--     admin Withdrawals page, statuses, emails and payout methods (bank,
--     bKash, Nagad, Rocket, PayPal, Wise) are all the existing ones. The
--     same payout verification as sellers is required.

-- 1. Codes -------------------------------------------------------------------
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{4,24}$'),
  created_at timestamptz not null default now()
);

-- 2. Who referred whom --------------------------------------------------------
create table if not exists public.referrals (
  referred_user_id uuid primary key references auth.users (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  check (referrer_id <> referred_user_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);

-- 3. Payouts reuse withdrawal_requests ---------------------------------------
alter table public.withdrawal_requests
  add column if not exists kind text not null default 'sales';
alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_kind_check;
alter table public.withdrawal_requests
  add constraint withdrawal_requests_kind_check check (kind in ('sales', 'referral'));

-- 4. Commissions --------------------------------------------------------------
create table if not exists public.referral_commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  referred_user_id uuid not null references auth.users (id) on delete cascade,
  side text not null check (side in ('buyer', 'seller')),
  sale_amount_usd numeric(12, 2) not null,
  durqo_fee_usd numeric(12, 2) not null,
  rate numeric(5, 4) not null default 0.25,
  commission_usd numeric(12, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'payable', 'void')),
  withdrawal_id uuid references public.withdrawal_requests (id) on delete set null,
  payable_at timestamptz,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, side)
);
create index if not exists referral_commissions_referrer_idx on public.referral_commissions (referrer_id, status);

-- 5. Access -------------------------------------------------------------------
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
alter table public.referral_commissions enable row level security;

drop policy if exists "Own referral code" on public.referral_codes;
create policy "Own referral code" on public.referral_codes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Referrer sees own referrals" on public.referrals;
create policy "Referrer sees own referrals" on public.referrals
  for select to authenticated using (referrer_id = auth.uid());

drop policy if exists "Referrer sees own commissions" on public.referral_commissions;
create policy "Referrer sees own commissions" on public.referral_commissions
  for select to authenticated using (referrer_id = auth.uid());

-- Reads only for signed-in users (their own rows, by the policies above);
-- every write goes through the service role or the function below.
revoke all on public.referral_codes from anon, authenticated;
revoke all on public.referrals from anon, authenticated;
revoke all on public.referral_commissions from anon, authenticated;
grant select on public.referral_codes to authenticated;
grant select on public.referrals to authenticated;
grant select on public.referral_commissions to authenticated;
grant select, insert, update, delete on public.referral_codes to service_role;
grant select, insert, update, delete on public.referrals to service_role;
grant select, insert, update, delete on public.referral_commissions to service_role;

-- 6. Withdrawing referral earnings --------------------------------------------
-- Available = payable commissions not tied to a live withdrawal (a
-- rejected or cancelled request releases them again, the same rule the
-- sales ledger uses).
create or replace function public.referral_available_balance(p_user_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(c.commission_usd), 0)
  from public.referral_commissions c
  left join public.withdrawal_requests w on w.id = c.withdrawal_id
  where c.referrer_id = p_user_id
    and c.status = 'payable'
    and (c.withdrawal_id is null or w.status in ('rejected', 'cancelled'));
$$;

create or replace function public.create_referral_withdrawal(
  p_payout_method text,
  p_payout_details text,
  p_payout_account_holder_name text,
  p_bdt_rate numeric default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_amount numeric;
  v_is_mfs boolean;
  v_daily_usd numeric;
  v_monthly_usd numeric;
  v_request public.withdrawal_requests;
begin
  if v_user is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_profile from public.profiles where id = v_user;
  if v_profile is null or coalesce(v_profile.is_active, true) = false then
    raise exception 'This account can''t request a withdrawal.';
  end if;
  if not coalesce(v_profile.payout_verified, false) then
    raise exception 'Please verify your identity before withdrawing referral earnings.';
  end if;

  if p_payout_method not in ('bank_transfer', 'bkash', 'rocket', 'nagad', 'paypal', 'wise', 'other') then
    raise exception 'Choose a payout method.';
  end if;
  if coalesce(trim(p_payout_details), '') = '' then
    raise exception 'Add your payout details.';
  end if;
  if coalesce(trim(p_payout_account_holder_name), '') = '' then
    raise exception 'Add the account holder''s name.';
  end if;

  v_is_mfs := p_payout_method in ('bkash', 'rocket', 'nagad');
  if v_is_mfs and (p_bdt_rate is null or p_bdt_rate <= 0) then
    raise exception 'Taka rate missing, please try again.';
  end if;

  -- One open referral withdrawal at a time.
  if exists (
    select 1 from public.withdrawal_requests
    where seller_id = v_user and kind = 'referral'
      and status not in ('paid', 'rejected', 'cancelled')
  ) then
    raise exception 'You already have a referral withdrawal in progress.';
  end if;

  v_amount := public.referral_available_balance(v_user);
  if v_amount < 10 then
    raise exception 'You can withdraw once you have at least $10 available.';
  end if;

  -- Same bKash / Rocket / Nagad limits as sales withdrawals (migrations
  -- 030-032): ৳50,000 a day and ৳300,000 a month per method, counting
  -- every withdrawal on the account.
  if v_is_mfs then
    select coalesce(sum(net_amount), 0) into v_daily_usd from public.withdrawal_requests
      where seller_id = v_user and payout_method = p_payout_method
        and status not in ('rejected', 'cancelled') and requested_at >= date_trunc('day', now());
    select coalesce(sum(net_amount), 0) into v_monthly_usd from public.withdrawal_requests
      where seller_id = v_user and payout_method = p_payout_method
        and status not in ('rejected', 'cancelled') and requested_at >= date_trunc('month', now());
    if (v_daily_usd + v_amount) * p_bdt_rate > 50000 or (v_monthly_usd + v_amount) * p_bdt_rate > 300000 then
      raise exception 'This is over the % limit for today or this month. Choose bank transfer instead.', p_payout_method;
    end if;
  end if;

  insert into public.withdrawal_requests (
    seller_id, kind, gross_amount, success_fee_amount, net_amount, order_count,
    payout_method, payout_details, payout_account_holder_name, status, bdt_rate, bdt_amount
  ) values (
    v_user, 'referral', v_amount, 0, v_amount, 0,
    p_payout_method, trim(p_payout_details), trim(p_payout_account_holder_name), 'requested',
    case when v_is_mfs then round(p_bdt_rate, 4) end,
    case when v_is_mfs then round(v_amount * p_bdt_rate) end
  ) returning * into v_request;

  update public.referral_commissions c
  set withdrawal_id = v_request.id, updated_at = now()
  where c.referrer_id = v_user
    and c.status = 'payable'
    and (
      c.withdrawal_id is null
      or exists (select 1 from public.withdrawal_requests w where w.id = c.withdrawal_id and w.status in ('rejected', 'cancelled'))
    );

  return v_request;
end;
$$;

revoke all on function public.referral_available_balance(uuid) from public, anon, authenticated;
grant execute on function public.referral_available_balance(uuid) to service_role;
revoke all on function public.create_referral_withdrawal(text, text, text, numeric) from public, anon;
grant execute on function public.create_referral_withdrawal(text, text, text, numeric) to authenticated, service_role;
