alter table public.famous_sentences
  add column up_count bigint not null default 0 check (up_count >= 0),
  add column down_count bigint not null default 0 check (down_count >= 0);

create table public.famous_votes (
  sentence_id text not null references public.famous_sentences (id) on delete cascade,
  anonymous_user_id uuid not null,
  kind text not null check (kind in ('up', 'down')),
  primary key (sentence_id, anonymous_user_id)
);

alter table public.famous_votes enable row level security;
alter table public.famous_votes force row level security;
revoke all on public.famous_votes from public, anon, authenticated;
grant select, insert on public.famous_votes to service_role;

create function public.famous_vote_state(p_sentence_id text, p_user_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('upCount', s.up_count, 'downCount', s.down_count, 'vote', v.kind)
  from public.famous_sentences s
  left join public.famous_votes v on v.sentence_id = s.id and v.anonymous_user_id = p_user_id
  where s.id = p_sentence_id and s.tags @> array['famous', 'from-history'];
$$;

create function public.cast_famous_vote(p_sentence_id text, p_user_id uuid, p_kind text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  insert into public.famous_votes (sentence_id, anonymous_user_id, kind)
  select id, p_user_id, p_kind from public.famous_sentences
  where id = p_sentence_id and tags @> array['famous', 'from-history']
  on conflict (sentence_id, anonymous_user_id) do nothing;

  if found then
    update public.famous_sentences
    set up_count = up_count + (p_kind = 'up')::integer,
        down_count = down_count + (p_kind = 'down')::integer
    where id = p_sentence_id;
  end if;

  return public.famous_vote_state(p_sentence_id, p_user_id);
end;
$$;

revoke all on function public.famous_vote_state(text, uuid) from public, anon, authenticated;
revoke all on function public.cast_famous_vote(text, uuid, text) from public, anon, authenticated;
grant execute on function public.famous_vote_state(text, uuid) to service_role;
grant execute on function public.cast_famous_vote(text, uuid, text) to service_role;
