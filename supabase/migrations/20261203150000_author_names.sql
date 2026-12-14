-- Sentences may be signed. A name is optional (none means anonymous), chosen at
-- checkout, frozen with the other checkout terms, and copied onto the message
-- when it is published. Removed sentences lose their name in public too.
--
-- publish_paid_message is left untouched: a BEFORE INSERT trigger on messages
-- copies the name from the paid intent, so the proven publish path stays as is.
-- The sealed archive format (thewall.archive.v1) does not include names, so
-- existing fingerprints never change.

alter table public.payment_intents
  add column if not exists author_name text;

alter table public.messages
  add column if not exists author_name text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payment_intents_author_name_ok') then
    alter table public.payment_intents
      add constraint payment_intents_author_name_ok check (
        author_name is null
        or (char_length(author_name) between 1 and 40
            and author_name = btrim(author_name)
            and author_name !~ '[[:cntrl:]]')
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'messages_author_name_ok') then
    alter table public.messages
      add constraint messages_author_name_ok check (
        author_name is null
        or (char_length(author_name) between 1 and 40
            and author_name = btrim(author_name)
            and author_name !~ '[[:cntrl:]]')
      );
  end if;
end;
$$;

comment on column public.payment_intents.author_name is
  'Optional signature chosen at checkout. Frozen with the other terms.';
comment on column public.messages.author_name is
  'Optional public signature, copied from the paid intent. Hidden in public once removed.';

-- The name is part of what was paid for: it cannot change after checkout.
create or replace function public.freeze_payment_intent_terms()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.message_text is distinct from old.message_text
     or new.message_hash is distinct from old.message_hash
     or new.amount is distinct from old.amount
     or new.recipient_wallet is distinct from old.recipient_wallet
     or new.currency is distinct from old.currency
     or new.network is distinct from old.network
     or new.event_id is distinct from old.event_id
     or new.anonymous_user_id is distinct from old.anonymous_user_id
     or new.claim_secret_hash is distinct from old.claim_secret_hash
     or new.author_name is distinct from old.author_name
  then
    raise exception 'intent_terms_frozen';
  end if;
  return new;
end;
$$;

-- Copy the signature from the paid intent onto the published message.
create or replace function public.messages_copy_author_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.payment_intent_id is not null then
    select pi.author_name into new.author_name
    from public.payment_intents pi
    where pi.id = new.payment_intent_id;
  end if;
  return new;
end;
$$;

revoke all on function public.messages_copy_author_name() from public, anon, authenticated;

drop trigger if exists messages_copy_author_name on public.messages;
create trigger messages_copy_author_name
  before insert on public.messages
  for each row execute function public.messages_copy_author_name();

-- Public feed: the name is public, but not once the sentence is removed.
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
  case when m.removed_at is not null then null else m.author_name end as author_name
from public.messages m;

grant select on public.public_messages to anon, authenticated, service_role;
