-- One vote per visitor per sentence: 👍 (🔥) or 👎, never both.

create or replace function public.reactions_block_after_down()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.message_downs
    where message_id = new.message_id and anonymous_user_id = new.anonymous_user_id
  ) then
    raise exception 'already_voted';
  end if;
  return new;
end;
$$;

drop trigger if exists reactions_block_after_down on public.reactions;
create trigger reactions_block_after_down
  before insert on public.reactions
  for each row execute function public.reactions_block_after_down();

create or replace function public.message_downs_block_after_fire()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.reactions
    where message_id = new.message_id and anonymous_user_id = new.anonymous_user_id
  ) then
    raise exception 'already_voted';
  end if;
  return new;
end;
$$;

drop trigger if exists message_downs_block_after_fire on public.message_downs;
create trigger message_downs_block_after_fire
  before insert on public.message_downs
  for each row execute function public.message_downs_block_after_fire();

revoke all on function public.reactions_block_after_down() from public, anon, authenticated;
revoke all on function public.message_downs_block_after_fire() from public, anon, authenticated;
