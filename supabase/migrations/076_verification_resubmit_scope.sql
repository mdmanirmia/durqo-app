-- 2026-12-17: a rejected verification can ask the seller to resubmit only a
-- corrected legal name (keeping the documents already uploaded) instead of
-- new documents.
--   verification_resubmit_scope  'documents' (upload new documents) or
--                                'name' (only correct legal_name)
-- Admin-only: locked in profiles_guard_self_update like the other
-- verification review columns.
alter table public.profiles
  add column if not exists verification_resubmit_scope text not null default 'documents'
    check (verification_resubmit_scope in ('documents', 'name'));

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

  return new;
end;
$function$;
