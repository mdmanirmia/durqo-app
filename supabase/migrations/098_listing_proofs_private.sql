-- 098: make income-proof screenshots private (Master Blueprint, Step 1 /
-- Phase 0 item P0-1).
--
-- APPLY ONLY AT RELEASE, together with the code that signs proof links
-- (src/lib/storage/proof-urls.ts). The live code before that release shows
-- these images through permanent public links; applying this first would
-- break them on durqo.com. See docs/RELEASE-CHECKLIST.md.
--
-- After this:
--   * the bucket is private, so "/object/public/listing-proofs/..." links stop working;
--   * nobody can read the files through the storage API with the public key;
--   * a seller can still read their own uploads (their own folder);
--   * pages show proofs through one-hour signed links made on the server.
--
-- Rollback: update storage.buckets set public = true where id = 'listing-proofs';
--           and re-create listing_proofs_public_read (select, bucket_id = 'listing-proofs').

update storage.buckets set public = false where id = 'listing-proofs';

drop policy if exists listing_proofs_public_read on storage.objects;

drop policy if exists listing_proofs_owner_read on storage.objects;
create policy listing_proofs_owner_read on storage.objects
  for select
  using (bucket_id = 'listing-proofs' and (auth.uid())::text = (storage.foldername(name))[1]);
