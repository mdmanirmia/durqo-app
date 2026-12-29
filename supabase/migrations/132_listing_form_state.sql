-- 28 Dec 2026 (owner): "Save Draft" on Add New Business. Everything the
-- seller has typed is kept on their private form draft (is_form_draft = true)
-- and filled back in when they return. Cleared when the draft is submitted.
-- Additive only; listings keeps its existing grants (no new table).
alter table public.listings add column if not exists form_state jsonb;
alter table public.listings add column if not exists form_saved_at timestamptz;
