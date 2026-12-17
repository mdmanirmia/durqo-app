-- 2026-12-17: identity verification rejections carry a list of reasons and
-- an admin choice of whether the seller may resubmit.
--   verification_rejection_reasons  the reasons admin ticked (the free-text
--                                   details stay in verification_rejection_reason)
--   verification_resubmit_allowed   false = final rejection, no resubmission
alter table public.profiles
  add column if not exists verification_rejection_reasons text[] not null default '{}',
  add column if not exists verification_resubmit_allowed boolean not null default true;

-- Same guard as before, plus: the new columns (and the rejection details)
-- are admin-only, and a seller whose rejection is final cannot move
-- themselves back to "pending" by resubmitting.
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

  -- Only the "pending" transition (a seller's own submission) is allowed
  -- from a plain session, and not after a final ("no resubmit") rejection.
  if new.verification_status is distinct from old.verification_status
     and (new.verification_status <> 'pending'
          or (old.verification_status = 'rejected' and not old.verification_resubmit_allowed)) then
    new.verification_status := old.verification_status;
    new.verification_method := old.verification_method;
    new.verification_document_paths := old.verification_document_paths;
    new.verification_submitted_at := old.verification_submitted_at;
  end if;

  return new;
end;
$function$;
