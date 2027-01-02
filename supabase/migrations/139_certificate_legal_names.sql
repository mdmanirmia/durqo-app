-- 2 Jan 2027 (owner: "buyer and seller er original name thakbe, mane legal
-- name"): the Certificate of Transfer is issued only with both parties'
-- full legal names. When a party has no legal name on file (no ID submitted
-- and no confidentiality terms signed), they enter it here before the
-- certificate is issued. Written only by the server (service role).
create table if not exists public.transfer_certificate_names (
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  legal_name text not null check (char_length(btrim(legal_name)) between 3 and 120),
  created_at timestamptz not null default now(),
  primary key (order_id, user_id)
);

alter table public.transfer_certificate_names enable row level security;

-- No policies: users never read or write this table directly.
revoke all on public.transfer_certificate_names from anon, authenticated;
grant select, insert, update, delete on public.transfer_certificate_names to service_role;
