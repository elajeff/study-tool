begin;
-- Removing a collection deletes the snapshots that used it. A summary belongs to its source revision,
-- so only forget which snapshot it was written for.
alter table public.source_digests alter column export_id drop not null;
alter table public.source_digests drop constraint source_digests_user_id_export_id_fkey;
alter table public.source_digests add constraint source_digests_user_id_export_id_fkey
  foreign key(user_id,export_id) references public.library_exports(user_id,id) on delete set null(export_id);
commit;
