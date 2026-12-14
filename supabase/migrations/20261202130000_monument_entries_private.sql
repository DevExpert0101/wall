-- ISSUE-004: the raw Monument table is no longer public.
--
-- anon/authenticated could SELECT public.monument_entries directly, which
-- exposed sentence_snapshot for Victors later removed under archive policy.
-- Public reads go only through public.public_monument_entries, a view that
-- runs as its owner (security_invoker = false) and redacts removed Victors.

drop policy if exists monument_entries_public_read on public.monument_entries;

revoke select on public.monument_entries from anon, authenticated;

grant select on public.public_monument_entries to anon, authenticated, service_role;
grant all on public.monument_entries to service_role;

comment on table public.monument_entries is
  'One entry per sealed Wall. Private: public readers use public_monument_entries, which redacts removed Victors.';
