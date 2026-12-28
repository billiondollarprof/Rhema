-- =============================================================================
-- Undo for 20261227193418_patient_details_log_closed.sql
--
-- Only the rule goes. No data is lost, and the log stays closed, because
-- nobody holds a right on the table.
-- =============================================================================

drop policy no_direct_use on public.patient_details_edits;
