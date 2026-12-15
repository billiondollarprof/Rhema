-- Undo for 20261215154712_unlocked_sessions_no_direct_use.sql.
drop policy if exists no_direct_use on private.unlocked_sessions;
