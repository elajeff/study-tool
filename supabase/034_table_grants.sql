-- New Supabase projects no longer grant API roles access to public tables by default.
-- Insert and update on notes stay limited to the columns granted in 004.
begin;
grant select, delete on public.notes to authenticated;
grant select, insert, update on public.study_profiles to authenticated;
grant select on public.assessment_receipts to authenticated;
commit;
