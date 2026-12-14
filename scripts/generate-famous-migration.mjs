// Writes the seed migration for public.famous_sentences from the bundled list.
// Run: npx tsx scripts/generate-famous-migration.mjs
import { writeFileSync } from "node:fs";
import { FAMOUS_SENTENCES, famousStyle } from "../src/lib/content/famous-sentences.ts";

const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const rows = FAMOUS_SENTENCES.map(
  (f, i) => `  (${q(f.id)}, ${q(f.text)}, ${q(f.author)}, ${q(f.source ?? null)}, ${q(famousStyle(f.id))}, ${i + 1})`,
).join(",\n");

const sql = `-- Words that lasted: famous sentences from history, in the database.
-- Read-only for the public; never numbered, never voted on, never a Victor.
-- Tagged 'famous' and 'from-history' so they can be told apart from paid sentences
-- and grouped later (other tags may follow).

create table if not exists public.famous_sentences (
  id text primary key,
  text text not null,
  author text not null,
  source text,
  style text not null default 'classic',
  tags text[] not null default array['famous', 'from-history']::text[],
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint famous_sentences_text_length check (char_length(text) between 1 and 140),
  constraint famous_sentences_author_length check (char_length(author) between 1 and 80),
  constraint famous_sentences_style check (style in ('classic', 'italic', 'script', 'carved', 'modern'))
);

create index if not exists famous_sentences_tags_idx on public.famous_sentences using gin (tags);

alter table public.famous_sentences enable row level security;
alter table public.famous_sentences force row level security;
revoke all on public.famous_sentences from public, anon, authenticated;
grant select on public.famous_sentences to anon, authenticated;
grant all on public.famous_sentences to service_role;

drop policy if exists famous_sentences_read on public.famous_sentences;
create policy famous_sentences_read on public.famous_sentences for select to anon, authenticated using (true);

comment on table public.famous_sentences is
  'Famous sentences from history shown on the wall. Public, read-only, tagged famous/from-history.';

insert into public.famous_sentences (id, text, author, source, style, position) values
${rows}
on conflict (id) do update set
  text = excluded.text,
  author = excluded.author,
  source = excluded.source,
  style = excluded.style,
  position = excluded.position;
`;
writeFileSync("supabase/migrations/20261203190000_famous_sentences.sql", sql);
console.log(`${FAMOUS_SENTENCES.length} famous sentences written`);
