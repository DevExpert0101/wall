-- ISSUE-016: the "never store a raw IP" guard on reaction_signals.subject never fired.
--
-- With standard_conforming_strings on, '\\.' is two characters (backslash,
-- backslash) followed by a dot, so the regex meant "backslash then any char" and
-- an IPv4 address like 1.2.3.4 passed. The app only writes hashed subjects
-- (publicReactionSubject), so this is defence in depth for anonymity.
--
-- The new guard refuses dotted IPv4 and colon-separated IPv6 addresses, and
-- keeps the Wall Key guard.

alter table public.reaction_signals
  drop constraint if exists reaction_signals_subject_safe;

alter table public.reaction_signals
  add constraint reaction_signals_subject_safe check (
    subject !~ '[0-9]{1,3}(\.[0-9]{1,3}){3}'
    and subject !~* '[0-9a-f]{1,4}(:[0-9a-f]{0,4}){2,7}'
    and subject !~* 'wall[_-]?key'
  ) not valid;

-- Rows written before this fix are checked too, when they allow it. A row that
-- holds an address stays readable to the service role and is reported here.
do $$
begin
  alter table public.reaction_signals validate constraint reaction_signals_subject_safe;
exception
  when check_violation then
    raise warning 'reaction_signals has rows with an address-like subject; review and delete them';
end;
$$;
