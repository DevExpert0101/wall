-- 👎 on a sentence. One per visitor per sentence, while the Wall is live,
-- counted on the message. It never affects the Victor (still most 🔥); on the
-- wall it shows as weathering: more cracks, capped so the sentence stays readable.

alter table public.messages
  add column if not exists down_count integer not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'messages_down_count_nonneg') then
    alter table public.messages add constraint messages_down_count_nonneg check (down_count >= 0);
  end if;
end;
$$;

create table if not exists public.message_downs (
  message_id uuid not null references public.messages (id) on delete cascade,
  anonymous_user_id uuid not null,
  event_id uuid not null references public.events (id),
  created_at timestamptz not null default now(),
  primary key (message_id, anonymous_user_id)
);

create index if not exists message_downs_event_idx on public.message_downs (event_id, created_at desc);

alter table public.message_downs enable row level security;
alter table public.message_downs force row level security;
revoke all on public.message_downs from public, anon, authenticated;
grant all on public.message_downs to service_role;

comment on table public.message_downs is
  'One 👎 per visitor per sentence. Private. Never used to choose the Victor.';

create or replace function public.add_down_reaction(
  p_message_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid;
  v_removed timestamptz;
  v_count integer;
begin
  select event_id, removed_at into v_event_id, v_removed
    from public.messages
    where id = p_message_id
    for update;

  if not found or v_removed is not null then
    raise exception 'message_not_found';
  end if;

  perform public.assert_event_live(v_event_id);

  begin
    insert into public.message_downs (message_id, anonymous_user_id, event_id)
    values (p_message_id, p_user_id, v_event_id);
  exception
    when unique_violation then
      raise exception 'duplicate_reaction';
  end;

  update public.messages
    set down_count = down_count + 1
    where id = p_message_id
    returning down_count into v_count;

  return jsonb_build_object('down_count', v_count);
end;
$$;

revoke all on function public.add_down_reaction(uuid, uuid) from public, anon, authenticated;
grant execute on function public.add_down_reaction(uuid, uuid) to service_role;

-- the public feed shows how weathered a sentence is (never who gave the 👎)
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
  m.down_count
from public.messages m;

grant select on public.public_messages to anon, authenticated, service_role;
