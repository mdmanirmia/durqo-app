-- 2026-12-15: a user can no longer send a message to themselves (sellers
-- were opening "Chat with Seller" on their own listing). NOT VALID so the
-- 3 self-messages already stored are kept untouched; every new insert or
-- update is checked.
alter table public.messages
  add constraint messages_not_self check (sender_id <> recipient_id) not valid;
