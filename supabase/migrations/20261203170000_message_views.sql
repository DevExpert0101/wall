-- "Seen by others": how many visitors opened a sentence. A visitor counts once
-- per sentence per day (keyed by a salted hash, never a raw address), so
-- refreshing does not inflate it. Views feed fame on the wall (with 🔥); they
-- never choose the Victor.

alter table public.messages
  add column if not exists view_count integer not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'messages_view_count_nonneg') then
    alter table public.messages add constraint messages_view_count_nonneg check (view_count >= 0);
  end if;
end;
$$;

create table if not exists public.message_views (
  message_id uuid not null references public.messages (id) on delete cascade,
  viewer_hash text not null,
  day date not null default current_date,
  primary key (message_id, viewer_hash, day),
  constraint message_views_viewer_hash_format check (viewer_hash ~ '^[0-9a-f]{16,64}$')
);

create index if not exists message_views_day_idx on public.message_views (day);

alter table public.message_views enable row level security;
alter table public.message_views force row level security;
revoke all on public.message_views from public, anon, authenticated;
grant all on public.message_views to service_role;

comment on table public.message_views is
  'One row per visitor (salted hash) per sentence per day. Private.';

create or replace function public.add_message_view(p_message_id uuid, p_viewer text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
  v_count integer;
begin
  if p_viewer !~ '^[0-9a-f]{16,64}$' then
    raise exception 'invalid_viewer';
  end if;
  if not exists (select 1 from public.messages where id = p_message_id and removed_at is null) then
    raise exception 'message_not_found';
  end if;

  insert into public.message_views (message_id, viewer_hash)
  values (p_message_id, p_viewer)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    update public.messages set view_count = view_count + 1 where id = p_message_id
      returning view_count into v_count;
  else
    select view_count into v_count from public.messages where id = p_message_id;
  end if;
  return jsonb_build_object('view_count', v_count, 'counted', v_inserted > 0);
end;
$$;

revoke all on function public.add_message_view(uuid, text) from public, anon, authenticated;
grant execute on function public.add_message_view(uuid, text) to service_role;

create or replace view public.public_messages
with (security_invoker = false) as
select
  m.id,
  m.event_id,
  m.public_number,
  case
    when m.removed_at is not null then 'Message removed under archive policy.'
    else m.text
  end as text,
  (m.removed_at is not null) as is_removed,
  m.reaction_count,
  m.published_at,
  m.final_rank,
  case when m.removed_at is not null then null else m.author_name end as author_name,
  m.down_count,
  m.view_count
from public.messages m;

grant select on public.public_messages to anon, authenticated, service_role;
