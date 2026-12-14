-- ISSUE-012: freeze the sealed archive.
--
-- The archive fingerprint (events.archive_hash) used to be checked against a
-- copy rebuilt from the live ledger, so a removal after the seal made /verify
-- report a mismatch. The exact bytes fingerprinted at seal time are now stored
-- here once and never changed. Public downloads serve them; a sentence removed
-- after the seal is withheld from the download, not from this sealed copy.
--
-- Private: only the service role reads or writes. Rows are write-once.

create table if not exists public.sealed_archives (
  event_id uuid primary key references public.events (id) on delete restrict,
  archive_hash text not null,
  merkle_root text not null,
  canonical_json text not null,
  sealed_at timestamptz not null default now(),
  constraint sealed_archives_archive_hash_sha256 check (archive_hash ~ '^[0-9a-f]{64}$'),
  constraint sealed_archives_merkle_root_sha256 check (merkle_root ~ '^[0-9a-f]{64}$'),
  constraint sealed_archives_json_present check (length(canonical_json) > 0)
);

alter table public.sealed_archives enable row level security;

revoke all on public.sealed_archives from anon, authenticated;
grant select, insert on public.sealed_archives to service_role;

create or replace function public.sealed_archives_write_once()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'sealed_archive_immutable';
end;
$$;

revoke all on function public.sealed_archives_write_once() from public, anon, authenticated;

drop trigger if exists sealed_archives_write_once on public.sealed_archives;
create trigger sealed_archives_write_once
  before update or delete on public.sealed_archives
  for each row execute function public.sealed_archives_write_once();

comment on table public.sealed_archives is
  'Exact archive bytes fingerprinted at seal time (one row per sealed Wall). Write-once and private.';
