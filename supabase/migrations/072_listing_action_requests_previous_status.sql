-- Dec 13, 2026 ("jodi kono live listing action required kora hoi auto draft
-- e chole jabe and issue resolve hole auto publish hoye jabe"): remember the
-- listing's status when the request was sent. A live listing is moved to
-- draft (unpublished) while the request is open; resolving it puts the
-- listing back to published.
alter table public.listing_action_requests
  add column if not exists previous_status text;
