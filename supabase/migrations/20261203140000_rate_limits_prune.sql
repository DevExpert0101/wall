-- ISSUE-019: rate_limits was never pruned, so it grew by one row per key per
-- window forever (and keys include hashed IPs).
--
-- No cron (a standing project decision). consume_rate_limit prunes in passing:
-- on about 1 call in 200 it deletes up to 500 rows whose window started more
-- than a day ago. The longest window in use is one hour (src/lib/abuse/keys.ts).

create index if not exists rate_limits_window_start_idx
  on public.rate_limits (window_start);

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid_rate_limit';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );

  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start)
  do update set count = rl.count + 1
  returning rl.count into v_count;

  if random() < 0.005 then
    perform public.prune_rate_limits(500);
  end if;

  return v_count <= p_limit;
end;
$$;

create or replace function public.prune_rate_limits(p_max_rows integer default 500)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.rate_limits
  where (key, window_start) in (
    select key, window_start
    from public.rate_limits
    where window_start < now() - interval '1 day'
    limit greatest(1, least(p_max_rows, 5000))
  );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.prune_rate_limits(integer) from public, anon, authenticated;
grant execute on function public.prune_rate_limits(integer) to service_role;

comment on function public.prune_rate_limits(integer) is
  'Deletes up to p_max_rows rate-limit windows older than one day. Called in passing by consume_rate_limit.';
