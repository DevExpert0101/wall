import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "supabase", "migrations");
const seedPath = path.join(root, "supabase", "seed.sql");
const testsDir = path.join(root, "supabase", "tests");

const EVENT_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const ADMIN_AUTH = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const TREASURY = "0x00000000000000000000000000000000000000aa";
const SENDER = "0x00000000000000000000000000000000000000bb";
const HASH_A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const HASH_B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const HASH_C = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
const TX_1 = `0x${"11".repeat(32)}`;
const TX_2 = `0x${"22".repeat(32)}`;
const TX_3 = `0x${"33".repeat(32)}`;
const TX_4 = `0x${"44".repeat(32)}`;

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`  ok  ${message}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${message}`);
}

function asJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

function includesError(error, fragment) {
  const text = error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
  return text.toLowerCase().includes(fragment.toLowerCase());
}

async function expectError(fn, fragment, message) {
  try {
    await fn();
    failed += 1;
    console.error(`  FAIL  ${message} (no error)`);
  } catch (error) {
    if (includesError(error, fragment)) {
      passed += 1;
      console.log(`  ok  ${message}`);
      return;
    }
    failed += 1;
    console.error(`  FAIL  ${message} (wanted "${fragment}", got ${error})`);
  }
}

async function execFile(db, filePath) {
  const sql = await readFile(filePath, "utf8");
  await db.exec(sql);
}

async function bootstrapRoles(db) {
  await db.exec(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin noinherit;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin noinherit;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin bypassrls;
      end if;
    end
    $$;
  `);
}

function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function insertIntent(db, { message, expiresSql = "now() + interval '15 minutes'" }) {
  const result = await db.query(
    `
    insert into public.payment_intents (
      event_id, anonymous_user_id, message_text, message_hash,
      amount, currency, network, recipient_wallet, status, expires_at
    ) values (
      $1, gen_random_uuid(), $2, $3,
      1, 'USD', 'bsc', $4, 'created', ${expiresSql}
    )
    returning id
    `,
    [EVENT_ID, message, sha256Hex(message), TREASURY],
  );
  return result.rows[0].id;
}

async function publish(db, intentId, txHash, tokenHash) {
  return db.query(
    `
    select public.publish_paid_message(
      $1::uuid, $2, $3, $4, 1, 'USD', 'bsc', $5
    ) as result
    `,
    [intentId, txHash, SENDER, TREASURY, tokenHash],
  );
}

async function main() {
  console.log("Verifying Supabase migrations with PGlite…");
  const db = new PGlite({ extensions: { pgcrypto } });

  await bootstrapRoles(db);

  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .sort();

  if (files.some((name) => name.startsWith("0001_"))) {
    throw new Error("Legacy 0001_init.sql is still present; split migrations would double-apply.");
  }

  for (const file of files) {
    process.stdout.write(`Applying ${file}… `);
    await execFile(db, path.join(migrationsDir, file));
    console.log("done");
  }

  process.stdout.write("Applying seed.sql… ");
  await execFile(db, seedPath);
  console.log("done");

  console.log("\nSchema and seed");
  await execFile(db, path.join(testsDir, "verify.sql"));
  assert(true, "verify.sql completed");
  await execFile(db, path.join(testsDir, "monument.sql"));
  assert(true, "monument.sql completed");

  const tables = await db.query(`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_name in (
        'events','event_counters','payment_intents','payments','messages',
        'reactions','message_ownership','reports','moderation_actions','admin_users',
        'admin_ops_actions','monument_entries','monument_state'
      )
    order by table_name
  `);
  assert(tables.rows.length === 13, "all 13 product tables exist");

  const viewCols = await db.query(`
    select column_name
    from information_schema.columns
    where table_schema = 'public' and table_name = 'public_messages'
    order by ordinal_position
  `);
  const colNames = viewCols.rows.map((row) => row.column_name);
  assert(
    ["id", "event_id", "public_number", "text", "is_removed", "reaction_count", "published_at", "final_rank"].every(
      (name) => colNames.includes(name),
    ),
    "public_messages exposes only public columns",
  );
  assert(!colNames.includes("text_hash"), "public_messages does not expose text_hash");

  const rls = await db.query(`
    select relname, relrowsecurity, relforcerowsecurity
    from pg_class
    where relname in ('payment_intents','payments','message_ownership','admin_users')
  `);
  assert(
    rls.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity),
    "sensitive tables have RLS forced",
  );

  console.log("\nConstraints");
  await expectError(
    () =>
      db.exec(`
        insert into public.events (slug, title, starts_at, ends_at)
        values ('bad-window', 'x', now(), now() - interval '1 hour')
      `),
    "events_window_valid",
    "rejects inverted event window",
  );
  await expectError(
    () =>
      db.query(
        `
        insert into public.payment_intents (
          event_id, anonymous_user_id, message_text, message_hash,
          amount, currency, network, recipient_wallet, expires_at
        ) values (
          $1, gen_random_uuid(), 'hello', $2,
          2, 'USD', 'bsc', $3, now() + interval '15 minutes'
        )
        `,
        [EVENT_ID, HASH_A, TREASURY],
      ),
    "payment_intents_amount_one_usdc",
    "rejects payment intent amount other than 1 USDC",
  );

  console.log("\nAtomic publish");
  await expectError(
    async () => {
      const intentId = await insertIntent(db, { message: "too soon", messageHash: HASH_A });
      await publish(db, intentId, TX_1, HASH_A);
    },
    "event_upcoming",
    "publish is refused while the event is upcoming",
  );

  await db.exec(`
    update public.events
    set
      starts_at = now() - interval '1 minute',
      ends_at = now() + interval '24 hours',
      archived_at = null,
      finalized_at = null
    where id = '${EVENT_ID}'
  `);

  const intent1 = await insertIntent(db, { message: "first sentence on the wall", messageHash: HASH_A });
  const intent2 = await insertIntent(db, { message: "second sentence on the wall", messageHash: HASH_B });

  const first = await publish(db, intent1, TX_1, HASH_A);
  const second = await publish(db, intent2, TX_2, HASH_B);
  const n1 = asJson(first.rows[0].result).public_number;
  const n2 = asJson(second.rows[0].result).public_number;
  assert(n1 === 1, "first publish receives #1");
  assert(n2 === 2, "second publish receives #2");

  await expectError(
    () => publish(db, intent1, TX_3, HASH_C),
    "intent_already_fulfilled",
    "same intent cannot publish twice",
  );

  const intent3 = await insertIntent(db, { message: "replayed transaction", messageHash: HASH_C });
  await expectError(
    () => publish(db, intent3, TX_1, HASH_C),
    "tx_already_used",
    "same transaction hash cannot publish twice",
  );

  const expiredId = await insertIntent(db, {
    message: "expired window",
    messageHash: HASH_A,
  });
  await db.query(
    `
    update public.payment_intents
    set created_at = now() - interval '20 minutes',
        expires_at = now() - interval '1 second'
    where id = $1
    `,
    [expiredId],
  );
  await expectError(
    () => publish(db, expiredId, TX_3, HASH_C),
    "intent_expired",
    "expired intent cannot publish",
  );

  const wrongRecipient = await insertIntent(db, { message: "wrong destination", messageHash: HASH_B });
  await expectError(
    () =>
      db.query(
        `
        select public.publish_paid_message(
          $1::uuid, $2, $3, $4, 1, 'USD', 'bsc', $5
        )
        `,
        [wrongRecipient, TX_3, SENDER, "0x00000000000000000000000000000000000000cc", HASH_C],
      ),
    "wrong_recipient",
    "recipient must match the intent treasury",
  );

  const messageId = (
    await db.query(`select id from public.messages where public_number = 1`)
  ).rows[0].id;
  const userA = "11111111-1111-1111-1111-111111111111";
  const idem = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const fire = await db.query(
    `select public.add_fire_reaction($1::uuid, $2::uuid, $3::uuid) as result`,
    [messageId, userA, idem],
  );
  assert(asJson(fire.rows[0].result).reaction_count === 1, "first fire increments to 1");
  const replay = await db.query(
    `select public.add_fire_reaction($1::uuid, $2::uuid, $3::uuid) as result`,
    [messageId, userA, idem],
  );
  assert(asJson(replay.rows[0].result).reaction_count === 1, "idempotent replay does not increment");
  assert(asJson(replay.rows[0].result).replayed === true, "idempotent replay is marked");
  await expectError(
    () => db.query(`select public.add_fire_reaction($1::uuid, $2::uuid)`, [messageId, userA]),
    "duplicate_reaction",
    "one fire per anonymous user per message",
  );

  console.log("\n\u{1F44E} weathering (never chooses the Victor)");
  const userC = "55555555-5555-4555-8555-555555555555";
  const down = await db.query(`select public.add_down_reaction($1::uuid, $2::uuid) as result`, [messageId, userC]);
  assert(asJson(down.rows[0].result).down_count === 1, "a thumbs-down is counted on the message");
  await expectError(
    () => db.query(`select public.add_down_reaction($1::uuid, $2::uuid)`, [messageId, userC]),
    "duplicate_reaction",
    "one thumbs-down per visitor per sentence",
  );
  const shownDown = await db.query(`select down_count from public.public_messages where id = $1`, [messageId]);
  assert(shownDown.rows[0].down_count === 1, "public_messages shows the thumbs-down count");
  const userB = "44444444-4444-4444-8444-444444444444";
  await db.query(`select public.add_down_reaction($1::uuid, $2::uuid)`, [messageId, userB]);
  await expectError(
    () => db.query(`select public.add_fire_reaction($1::uuid, $2::uuid)`, [messageId, userB]),
    "already_voted",
    "a visitor who wore a sentence down cannot also keep it",
  );
  await expectError(
    () => db.query(`select public.add_down_reaction($1::uuid, $2::uuid)`, [messageId, userA]),
    "already_voted",
    "a visitor who kept a sentence cannot also wear it down",
  );
  const stillFire = await db.query(`select reaction_count from public.messages where id = $1`, [messageId]);
  assert(stillFire.rows[0].reaction_count === 1, "a thumbs-down does not change the fire count");

  console.log("\nViews: seen by others, once per visitor per day");
  const viewer = "ab".repeat(16);
  const v1 = await db.query(`select public.add_message_view($1::uuid, $2) as result`, [messageId, viewer]);
  assert(asJson(v1.rows[0].result).view_count === 1, "a first view is counted");
  const v2 = await db.query(`select public.add_message_view($1::uuid, $2) as result`, [messageId, viewer]);
  assert(asJson(v2.rows[0].result).view_count === 1 && asJson(v2.rows[0].result).counted === false, "the same visitor the same day is not counted twice");
  await expectError(
    () => db.query(`select public.add_message_view($1::uuid, $2)`, [messageId, "not-a-hash"]),
    "invalid_viewer",
    "a view needs a hashed viewer, never a raw address",
  );
  const seen = await db.query(`select view_count from public.public_messages where id = $1`, [messageId]);
  assert(seen.rows[0].view_count === 1, "public_messages shows the view count");

  console.log("\nClose, refuse writes, persist ranks");
  await expectError(
    () => db.query(`select public.finalize_event_rankings($1::uuid)`, [EVENT_ID]),
    "event_still_live",
    "rankings cannot persist while The Wall is live",
  );

  await db.exec(`
    update public.events
    set ends_at = now() - interval '1 second'
    where id = '${EVENT_ID}'
  `);

  const lateIntent = await insertIntent(db, { message: "too late", messageHash: HASH_C });
  await expectError(
    () => publish(db, lateIntent, TX_4, HASH_C),
    "event_ended",
    "publish is refused after ends_at",
  );
  await expectError(
    () => db.query(`select public.add_fire_reaction($1::uuid, $2::uuid)`, [messageId, "22222222-2222-2222-2222-222222222222"]),
    "event_ended",
    "reactions are refused after ends_at",
  );
  await expectError(
    () => db.query(`select public.add_down_reaction($1::uuid, $2::uuid)`, [messageId, "33333333-3333-3333-3333-333333333333"]),
    "event_ended",
    "a thumbs-down is refused after ends_at",
  );

  await db.query(`select public.finalize_event_rankings($1::uuid)`, [EVENT_ID]);
  const ranks = await db.query(`
    select public_number, final_rank, reaction_count
    from public.messages
    where event_id = '${EVENT_ID}'
    order by final_rank
  `);
  assert(ranks.rows[0].public_number === 1 && ranks.rows[0].final_rank === 1, "highest 🔥 receives final rank #1");
  assert(ranks.rows[1].public_number === 2 && ranks.rows[1].final_rank === 2, "lower 🔥 receives final rank #2");

  const monument = await db.query(`
    select monument_number, position, x, y, width, height, sentence_snapshot,
           original_public_number, final_rank, winning_margin, event_id, message_id
    from public.monument_entries
  `);
  assert(monument.rows.length === 1, "one Monument entry after finalize");
  assert(monument.rows[0].monument_number === 1, "first Monument number is 1");
  const expectedPlot = await db.query(`select * from public.monument_plot(1)`);
  assert(monument.rows[0].position === 1, "first canvas position is 1");
  assert(monument.rows[0].x === expectedPlot.rows[0].x && monument.rows[0].y === expectedPlot.rows[0].y, "first sentence uses the assigned plot");
  assert(monument.rows[0].width === expectedPlot.rows[0].width && monument.rows[0].height === expectedPlot.rows[0].height, "every plot uses the equal cell size");
  assert(monument.rows[0].x >= 0 && monument.rows[0].y >= 0, "plot stays on the canvas");
  assert(monument.rows[0].sentence_snapshot === "first sentence on the wall", "canvas stores the winning sentence");
  assert(monument.rows[0].original_public_number === 1, "Victor is the rank #1 inscription");
  assert(monument.rows[0].final_rank === 1, "Monument stores rank 1");
  assert(monument.rows[0].winning_margin === 1, "winning margin is winner 🔥 minus second");
  const sealedEvent = await db.query(`
    select winning_message_id, monument_entry_id from public.events where id = '${EVENT_ID}'
  `);
  assert(sealedEvent.rows[0].winning_message_id === monument.rows[0].message_id, "event stores the Victor");
  assert(Boolean(sealedEvent.rows[0].monument_entry_id), "event stores the Monument entry");

  // ISSUE-002: the Monument grows by screens instead of refusing Victor 26.
  // Mirrors src/lib/monument/canvas.ts plotForPosition (1440x900, 280x160 cells).
  const tsPlot = (position) => {
    const spanX = 1440 - 280;
    const spanY = 900 - 160;
    const mix = (salt) => (BigInt(position) * 747796405n + salt) & 4294967295n;
    const band = Math.floor((position - 1) / 25);
    return {
      x: Number(mix(17n) % BigInt(spanX + 1)),
      y: Number(mix(41n) % BigInt(spanY + 1)) + band * 900,
    };
  };
  for (const position of [1, 25, 26, 51, 100]) {
    const sqlPlot = (await db.query(`select * from public.monument_plot(${position})`)).rows[0];
    const expected = tsPlot(position);
    assert(
      sqlPlot.x === expected.x && sqlPlot.y === expected.y,
      `monument_plot(${position}) matches canvas.ts`,
    );
  }
  const stateCap = await db.query(`select capacity from public.monument_state where singleton = true`);
  assert(stateCap.rows[0].capacity === null, "Monument has no default capacity cap");

  await db.query(`select public.finalize_event_rankings($1::uuid)`, [EVENT_ID]);
  const ranksAgain = await db.query(`
    select public_number, final_rank from public.messages
    where event_id = '${EVENT_ID}'
    order by public_number
  `);
  assert(
    ranksAgain.rows[0].final_rank === 1 && ranksAgain.rows[1].final_rank === 2,
    "finalize is idempotent",
  );
  const monumentAgain = await db.query(`
    select count(*)::int as n, min(monument_number)::int as first
    from public.monument_entries
  `);
  assert(monumentAgain.rows[0].n === 1, "second finalize does not create another Monument entry");
  assert(monumentAgain.rows[0].first === 1, "Monument number is unchanged");
  const plotAgain = await db.query(`select position, x, y, sentence_snapshot from public.monument_entries`);
  assert(plotAgain.rows[0].position === 1 && plotAgain.rows[0].x === monument.rows[0].x && plotAgain.rows[0].y === monument.rows[0].y, "repeat finalize does not move the sentence");
  assert(plotAgain.rows[0].sentence_snapshot === "first sentence on the wall", "repeat finalize does not rewrite the sentence");
  const state = await db.query(`select next_number from public.monument_state where singleton = true`);
  assert(state.rows[0].next_number === 2, "next Monument number advanced once");
  await expectError(
    () =>
      db.exec(`
        insert into public.monument_entries (
          monument_number, position, x, y, width, height, sentence_snapshot,
          event_id, message_id, original_public_number,
          final_reaction_count, winning_margin, wall_total_messages, wall_total_reactions, sealed_at
        ) values (
          2, 2, 280, 0, 280, 168, 'duplicate',
          '${EVENT_ID}', '${messageId}', 1, 1, 0, 2, 1, now()
        )
      `),
    "monument_entries_event_unique",
    "duplicate Monument entry for the same Wall is impossible",
  );

  await db.exec(`
    update public.messages
    set removed_at = now(), removal_reason_code = 'spam', moderation_status = 'removed'
    where public_number = 2 and event_id = '${EVENT_ID}'
  `);
  const redacted = await db.query(`
    select public_number, text, is_removed, final_rank
    from public.public_messages
    where public_number = 2
  `);
  assert(redacted.rows[0].public_number === 2, "removed messages keep their number");
  assert(Boolean(redacted.rows[0].is_removed), "removed flag is public");
  assert(
    redacted.rows[0].text === "Message removed under archive policy.",
    "removed text is archival, not original",
  );
  assert(redacted.rows[0].final_rank === 2, "removed messages keep their final rank");

  console.log("\nAdmin moderation audit");
  await db.exec(`
    insert into public.admin_users (auth_user_id, email)
    values ('${ADMIN_AUTH}', 'ops@example.com')
  `);
  const liveId = (await db.query(`select id from public.messages where public_number = 1`)).rows[0].id;
  await expectError(
    () =>
      db.query(
        `select public.moderate_message($1::uuid, $2::uuid, 'remove', 'spam', 'promo', false)`,
        [liveId, ADMIN_AUTH],
      ),
    "confirmation_required",
    "remove requires confirmation",
  );
  await db.query(
    `select public.moderate_message($1::uuid, $2::uuid, 'remove', 'spam', 'promo', true)`,
    [liveId, ADMIN_AUTH],
  );
  const moderated = await db.query(
    `select moderation_status, removal_reason_code from public.messages where id = '${liveId}'`,
  );
  assert(moderated.rows[0].moderation_status === "removed", "confirmed remove updates the message");
  const eventFanout = await db.query(
    `select text from public.public_message_events where public_number = 1`,
  );
  if (eventFanout.rows.length > 0) {
    assert(
      eventFanout.rows.every((row) => row.text === "Message removed under archive policy."),
      "remove redacts public_message_events text",
    );
  }
  const audit = await db.query(
    `select action, reason from public.moderation_actions where message_id = '${liveId}' order by created_at`,
  );
  assert(audit.rows.length === 1 && audit.rows[0].action === "remove", "remove is audited in the same transaction");
  assert(String(audit.rows[0].reason).includes("spam"), "audit stores the moderation reason");

  await db.exec(`
    insert into public.reports (message_id, reporter_user_id, category, status)
    values ('${liveId}', gen_random_uuid(), 'spam', 'open')
  `);
  const reportId = (await db.query(`select id from public.reports where message_id = '${liveId}'`)).rows[0].id;
  await expectError(
    () =>
      db.query(
        `select public.review_report($1::uuid, $2::uuid, 'other', 'not a violation', false)`,
        [reportId, ADMIN_AUTH],
      ),
    "confirmation_required",
    "dismissing a report requires confirmation",
  );
  await db.query(
    `select public.review_report($1::uuid, $2::uuid, 'other', 'not a violation', true)`,
    [reportId, ADMIN_AUTH],
  );
  const dismissed = await db.query(`select status from public.reports where id = '${reportId}'`);
  assert(dismissed.rows[0].status === "dismissed", "confirmed dismiss updates the report");
  const dismissAudit = await db.query(
    `select action from public.moderation_actions where action = 'dismiss' and message_id = '${liveId}'`,
  );
  assert(dismissAudit.rows.length === 1, "report dismiss is audited");

  await db.query(
    `select public.moderate_message($1::uuid, $2::uuid, 'restore', 'other', 'false positive', true)`,
    [liveId, ADMIN_AUTH],
  );
  const restored = await db.query(
    `select removed_at, moderation_status from public.messages where id = '${liveId}'`,
  );
  assert(restored.rows[0].removed_at == null, "restore clears removal");
  const auditCount = await db.query(
    `select count(*)::int as n from public.moderation_actions where message_id = '${liveId}'`,
  );
  assert(auditCount.rows[0].n === 3, "restore is audited");

  await execFile(db, path.join(testsDir, "numbering.sql"));
  const dupes = await db.query(`
    select event_id, public_number, count(*)
    from public.messages
    group by event_id, public_number
    having count(*) > 1
  `);
  assert(dupes.rows.length === 0, "no duplicate public numbers");

  const drift = await db.query(`
    select c.event_id
    from public.event_counters c
    where c.total_messages is distinct from (
      select count(*) from public.messages m where m.event_id = c.event_id
    )
  `);
  assert(drift.rows.length === 0, "event_counters.total_messages matches row count");

  console.log("\nRLS as anon");
  async function asAnon(fn) {
    await db.exec("begin; set local role anon;");
    try {
      return await fn();
    } finally {
      try {
        await db.exec("rollback;");
      } catch {
        // Transaction may already be aborted.
      }
    }
  }

  const visibleEvents = await asAnon(() => db.query("select count(*)::int as n from public.events"));
  assert(visibleEvents.rows[0].n === 1, "anon can read events");
  const visibleCounters = await asAnon(() => db.query("select total_messages from public.event_counters"));
  assert(visibleCounters.rows.length === 1, "anon can read event_counters");
  const visibleView = await asAnon(() =>
    db.query("select public_number, text, is_removed from public.public_messages"),
  );
  assert(visibleView.rows.length === 2, "anon can read public_messages");

  await expectError(
    () => asAnon(() => db.query("select * from public.payment_intents")),
    "permission denied",
    "anon cannot read payment_intents",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.payments")),
    "permission denied",
    "anon cannot read payments",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.messages")),
    "permission denied",
    "anon cannot read messages directly",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.message_ownership")),
    "permission denied",
    "anon cannot read ownership tokens",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.message_claims")),
    "permission denied",
    "anon cannot read wall key hashes",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.prize_nominations")),
    "permission denied",
    "anon cannot read prize payouts",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.claim_challenges")),
    "permission denied",
    "anon cannot read claim challenges",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.claim_sessions")),
    "permission denied",
    "anon cannot read claim sessions",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.claim_attempts")),
    "permission denied",
    "anon cannot read claim attempts",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.reaction_signals")),
    "permission denied",
    "anon cannot read reaction signals",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.reactions")),
    "permission denied",
    "anon cannot read reactions",
  );
  await expectError(
    () =>
      asAnon(() =>
        db.query(`select public.add_fire_reaction($1::uuid, $2::uuid)`, [
          "11111111-1111-4111-8111-111111111111",
          "22222222-2222-4222-8222-222222222222",
        ]),
      ),
    "permission denied",
    "anon cannot execute add_fire_reaction",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.admin_users")),
    "permission denied",
    "anon cannot read admin_users",
  );
  const famous = await asAnon(() =>
    db.query("select count(*)::int as n, bool_and(tags @> array['famous','from-history']) as tagged from public.famous_sentences"),
  );
  assert(famous.rows[0].n >= 100 && famous.rows[0].tagged === true, "famous sentences are public and tagged famous/from-history");
  await expectError(
    () => asAnon(() => db.query("insert into public.famous_sentences (id, text, author) values ('x', 'x', 'x')")),
    "permission denied",
    "anon cannot add famous sentences",
  );
  const castHistoricalVote = (id, voter, vote) =>
    db.query("select public.cast_famous_vote($1, $2, $3) as state", [id, voter, vote]);
  await expectError(
    () => asAnon(() => castHistoricalVote("f01", ADMIN_AUTH, "up")),
    "permission denied",
    "anon votes on historical sentences through the rate-limited API",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.famous_votes")),
    "permission denied",
    "anon cannot read historical vote identities",
  );
  await db.exec("begin; set local role service_role;");
  try {
    const first = asJson((await castHistoricalVote("f01", ADMIN_AUTH, "up")).rows[0].state);
    const repeated = asJson((await castHistoricalVote("f01", ADMIN_AUTH, "down")).rows[0].state);
    const second = asJson((await castHistoricalVote("f01", EVENT_ID, "down")).rows[0].state);
    const publicState = asJson((await db.query("select public.famous_vote_state('f01', null) as state")).rows[0].state);
    assert(first.upCount === 1 && first.downCount === 0 && first.vote === "up", "historical upvotes update the aggregate");
    assert(repeated.upCount === 1 && repeated.downCount === 0 && repeated.vote === "up", "retrying with the opposite vote keeps the first vote");
    assert(second.upCount === 1 && second.downCount === 1 && second.vote === "down", "distinct historical voters can vote in either direction");
    assert(publicState.upCount === 1 && publicState.downCount === 1 && publicState.vote === null, "anonymous history reads show counts without a personal vote");
    assert((await castHistoricalVote("missing", ADMIN_AUTH, "up")).rows[0].state === null, "unknown historical inscriptions cannot receive votes");
  } finally {
    await db.exec("rollback;");
  }
  await expectError(
    () => asAnon(() => db.query("select * from public.message_views")),
    "permission denied",
    "anon cannot read who viewed what",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.message_downs")),
    "permission denied",
    "anon cannot read who gave a thumbs-down",
  );
  await expectError(
    () =>
      asAnon(() =>
        db.query(`select public.add_down_reaction($1::uuid, $2::uuid)`, [
          "11111111-1111-4111-8111-111111111111",
          "22222222-2222-4222-8222-222222222222",
        ]),
      ),
    "permission denied",
    "anon cannot execute add_down_reaction",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.reports")),
    "permission denied",
    "anon cannot read reports",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.moderation_actions")),
    "permission denied",
    "anon cannot read moderation audit",
  );
  await expectError(
    () => asAnon(() => db.query("select * from public.admin_ops_actions")),
    "permission denied",
    "anon cannot read operations audit",
  );
  await expectError(
    () =>
      asAnon(() =>
        db.exec(`
          insert into public.messages (
            event_id, public_number, payment_intent_id, text, text_hash
          ) values (
            '${EVENT_ID}', 99, gen_random_uuid(), 'should fail', '${HASH_A}'
          )
        `),
      ),
    "permission denied",
    "anon cannot insert messages",
  );
  await expectError(
    () =>
      asAnon(() =>
        db.query(
          `select public.publish_paid_message(
            gen_random_uuid(), $1, $2, $3, 1, 'USD', 'bsc', $4
          )`,
          [TX_3, SENDER, TREASURY, HASH_C],
        ),
      ),
    "permission denied",
    "anon cannot execute publish_paid_message",
  );
  await expectError(
    () =>
      asAnon(() =>
        db.query(
          `select public.moderate_message(
            gen_random_uuid(), gen_random_uuid(), 'remove', 'spam', 'x', true
          )`,
        ),
      ),
    "permission denied",
    "anon cannot execute moderate_message",
  );
  await expectError(
    () => asAnon(() => db.exec(`update public.events set title = 'hacked'`)),
    "permission denied",
    "anon cannot update events",
  );
  const visibleMonument = await asAnon(() =>
    db.query("select monument_number, original_public_number from public.public_monument_entries"),
  );
  assert(visibleMonument.rows.length === 1, "anon can read public Monument entries");
  assert(visibleMonument.rows[0].monument_number === 1, "public Monument number is sequential");
  await expectError(
    () => asAnon(() => db.query("select sentence_snapshot from public.monument_entries")),
    "permission denied",
    "anon cannot read the raw monument_entries (removed Victor text stays private)",
  );
  await expectError(
    () => asAnon(() => db.query("select 1 from public.monument_entries")),
    "permission denied",
    "anon cannot probe the raw monument_entries",
  );
  await expectError(
    () => asAnon(() => db.query("select next_number from public.monument_state")),
    "permission denied",
    "anon cannot read monument_state",
  );
  await expectError(
    () =>
      asAnon(() =>
        db.exec(`
          insert into public.monument_entries (
            monument_number, position, x, y, width, height, sentence_snapshot,
            event_id, message_id, original_public_number,
            final_reaction_count, winning_margin, wall_total_messages, wall_total_reactions, sealed_at
          ) values (
            99, 99, 0, 0, 280, 168, 'forged',
            '${EVENT_ID}', '${messageId}', 1, 1, 0, 2, 1, now()
          )
        `),
      ),
    "permission denied",
    "anon cannot create a Monument entry",
  );
  await expectError(
    () => asAnon(() => db.exec(`update public.monument_entries set monument_number = 8`)),
    "permission denied",
    "anon cannot modify a Monument entry",
  );
  await expectError(
    () => asAnon(() => db.exec(`update public.events set winning_message_id = null`)),
    "permission denied",
    "anon cannot change the Victor",
  );
  await expectError(
    () => asAnon(() => db.exec(`update public.messages set final_rank = 9`)),
    "permission denied",
    "anon cannot change final ranks",
  );
  await expectError(
    () => asAnon(() => db.query(`select public.finalize_event_rankings($1::uuid)`, [EVENT_ID])),
    "permission denied",
    "anon cannot execute finalize_event_rankings",
  );

  console.log("\nSealed archive is private and write-once (ISSUE-012)");
  await expectError(
    () => asAnon(() => db.query("select 1 from public.sealed_archives")),
    "permission denied",
    "anon cannot read sealed_archives",
  );
  await db.exec("begin;");
  try {
    await db.query(
      `insert into public.sealed_archives (event_id, archive_hash, merkle_root, canonical_json)
       values ($1, repeat('a', 64), repeat('b', 64), '{"sealed":true}')`,
      [EVENT_ID],
    );
    await db.exec("savepoint sealed;");
    await expectError(
      () => db.query(`update public.sealed_archives set canonical_json = '{"sealed":false}'`),
      "sealed_archive_immutable",
      "a sealed archive cannot be rewritten",
    );
    await db.exec("rollback to savepoint sealed;");
    await expectError(
      () => db.query(`delete from public.sealed_archives`),
      "sealed_archive_immutable",
      "a sealed archive cannot be deleted",
    );
    await db.exec("rollback to savepoint sealed;");
    await expectError(
      () =>
        db.query(
          `insert into public.sealed_archives (event_id, archive_hash, merkle_root, canonical_json)
           values ($1, repeat('c', 64), repeat('d', 64), '{}')`,
          [EVENT_ID],
        ),
      "duplicate key",
      "one sealed archive per Wall",
    );
    await db.exec("rollback to savepoint sealed;");
    await expectError(
      () => db.query(`insert into public.sealed_archives (event_id, archive_hash, merkle_root, canonical_json)
        values (gen_random_uuid(), 'not-a-hash', repeat('d', 64), '{}')`),
      "sealed_archives_archive_hash_sha256",
      "sealed archive fingerprint must be SHA-256 hex",
    );
  } finally {
    await db.exec("rollback;");
  }

  console.log("\nRate limits are pruned (ISSUE-019)");
  await db.exec("begin;");
  try {
    await db.query(`insert into public.rate_limits (key, window_start, count) values
      ('prune:old', now() - interval '3 days', 4),
      ('prune:fresh', now() - interval '10 minutes', 2)`);
    const pruned = await db.query(`select public.prune_rate_limits(500) as n`);
    const left = await db.query(`select key from public.rate_limits where key like 'prune:%' order by key`);
    assert(pruned.rows[0].n >= 1, "prune_rate_limits deletes windows older than a day");
    assert(
      left.rows.length === 1 && left.rows[0].key === "prune:fresh",
      "prune_rate_limits keeps current windows",
    );
    const still = await db.query(`select public.consume_rate_limit('prune:fresh-call', 3, 60) as ok`);
    assert(still.rows[0].ok === true, "consume_rate_limit still counts after the prune change");
  } finally {
    await db.exec("rollback;");
  }
  await expectError(
    () => asAnon(() => db.query(`select public.prune_rate_limits(10)`)),
    "permission denied",
    "anon cannot execute prune_rate_limits",
  );

  console.log("\nReaction signals never hold an address (ISSUE-016)");
  for (const [subject, label] of [
    ["addr:1.2.3.4", "an IPv4 subject"],
    ["10.0.0.255", "a bare IPv4 subject"],
    ["addr:2001:db8::1", "an IPv6 subject"],
    ["wall-key:abcd", "a Wall Key subject"],
  ]) {
    await expectError(
      () => db.query(`insert into public.reaction_signals (kind, subject) values ('ip_burst', $1)`, [subject]),
      "reaction_signals_subject_safe",
      `reaction signal refuses ${label}`,
    );
  }
  await db.exec("begin;");
  try {
    await db.query(`insert into public.reaction_signals (kind, subject) values ('ip_burst', 'addr:abcdef012345')`);
    passed += 1;
    console.log("  ok  reaction signal accepts a hashed subject");
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  reaction signal accepts a hashed subject (${error})`);
  } finally {
    await db.exec("rollback;");
  }

  console.log("\nSigned sentences (author names)");
  await db.exec("begin;");
  try {
    const signed = await insertIntent(db, { message: "Signed and paid." });
    await db.query(`update public.payment_intents set author_name = null where id = $1`, [signed]).catch(() => null);
    await db.exec("savepoint pre_name;");
    // the name is set at checkout (insert); here we set it through a fresh intent
    const named = await db.query(
      `insert into public.payment_intents (
         event_id, anonymous_user_id, message_text, message_hash,
         amount, currency, network, recipient_wallet, status, expires_at, author_name
       ) values ($1, gen_random_uuid(), 'Signed and paid, too.', $2, 1, 'USD', 'bsc', $3, 'created',
         now() + interval '15 minutes', 'Ada Lovelace')
       returning id`,
      [EVENT_ID, sha256Hex("Signed and paid, too."), TREASURY],
    );
    const namedId = named.rows[0].id;
    await expectError(
      () => db.query(`update public.payment_intents set author_name = 'Someone Else' where id = $1`, [namedId]),
      "intent_terms_frozen",
      "a signature cannot change after checkout",
    );
    await db.exec("rollback to savepoint pre_name;");
    const named2 = await db.query(
      `insert into public.payment_intents (
         event_id, anonymous_user_id, message_text, message_hash,
         amount, currency, network, recipient_wallet, status, expires_at, author_name
       ) values ($1, gen_random_uuid(), 'Signed and paid, too.', $2, 1, 'USD', 'bsc', $3, 'created',
         now() + interval '15 minutes', 'Ada Lovelace')
       returning id`,
      [EVENT_ID, sha256Hex("Signed and paid, too."), TREASURY],
    );
    const message = await db.query(
      `insert into public.messages (event_id, public_number, payment_intent_id, text, text_hash)
       values ($1, 900, $2, 'Signed and paid, too.', $3)
       returning id, author_name`,
      [EVENT_ID, named2.rows[0].id, sha256Hex("Signed and paid, too.")],
    );
    assert(message.rows[0].author_name === "Ada Lovelace", "the paid signature is copied onto the message");
    const shown = await db.query(`select author_name from public.public_messages where id = $1`, [message.rows[0].id]);
    assert(shown.rows[0].author_name === "Ada Lovelace", "public_messages shows the signature");
    await db.query(`update public.messages set removed_at = now(), removal_reason_code = 'spam', moderation_status = 'removed' where id = $1`, [message.rows[0].id]);
    const hidden = await db.query(`select author_name from public.public_messages where id = $1`, [message.rows[0].id]);
    assert(hidden.rows[0].author_name === null, "a removed sentence loses its signature in public");
    await db.exec("savepoint long_name;");
    await expectError(
      () =>
        db.query(
          `insert into public.payment_intents (
             event_id, anonymous_user_id, message_text, message_hash,
             amount, currency, network, recipient_wallet, status, expires_at, author_name
           ) values ($1, gen_random_uuid(), 'x', $2, 1, 'USD', 'bsc', $3, 'created',
             now() + interval '15 minutes', $4)`,
          [EVENT_ID, sha256Hex("x"), TREASURY, "N".repeat(41)],
        ),
      "payment_intents_author_name_ok",
      "a signature is at most 40 characters",
    );
    await db.exec("rollback to savepoint long_name;");
    const anon = await db.query(`select author_name from public.payment_intents where id = $1`, [signed]);
    assert(anon.rows[0].author_name === null, "an unsigned checkout stays anonymous");
  } finally {
    await db.exec("rollback;");
  }

  console.log("\nFrozen checkout terms and text hash");
  await expectError(
    () =>
      db.query(`update public.payment_intents set message_text = 'hacked after pay' where id = $1`, [
        intent1,
      ]),
    "intent_terms_frozen",
    "payment intent message cannot be changed after insert",
  );
  await expectError(
    () =>
      db.query(
        `update public.payment_intents set recipient_wallet = $1 where id = $2`,
        ["0x00000000000000000000000000000000000000cc", intent1],
      ),
    "intent_terms_frozen",
    "payment intent recipient cannot be changed after insert",
  );
  const mismatchIntent = await insertIntent(db, { message: "bound sentence" });
  await expectError(
    () =>
      db.query(
        `
        insert into public.messages (
          event_id, public_number, payment_intent_id, text, text_hash
        ) values (
          $1, 99, $2, 'bound sentence', $3
        )
        `,
        [EVENT_ID, mismatchIntent, HASH_A],
      ),
    "hash_mismatch",
    "message text_hash must equal sha256 of text",
  );

  console.log("\nRead-path helpers");
  const pulse = await db.query(`select public.wall_pulse($1::uuid, $2::uuid[]) as result`, [
    EVENT_ID,
    [messageId],
  ]);
  const pulseJson = asJson(pulse.rows[0].result);
  assert(pulseJson.total_messages === 2, "wall_pulse returns counter totals");
  assert(pulseJson.latest_public_number === 2, "wall_pulse returns the latest public number");
  assert(Number(pulseJson.counts[messageId]) === 1, "wall_pulse returns requested reaction counts");
  const hour = await db.query(
    `select hour_count, hour_minutes from public.hour_reaction_counts($1::uuid, now() - interval '1 hour', 200)`,
    [EVENT_ID],
  );
  assert(hour.rows.length >= 1, "hour_reaction_counts aggregates in the database");
  assert(Number(hour.rows[0].hour_count) >= 1, "hour_reaction_counts returns unique 🔥 in the window");
  assert(Number(hour.rows[0].hour_minutes) >= 1, "hour_reaction_counts returns distinct minutes");
  await expectError(
    () => asAnon(() => db.query(`select public.wall_pulse($1::uuid, '{}'::uuid[])`, [EVENT_ID])),
    "permission denied",
    "anon cannot execute wall_pulse",
  );

  console.log("\nLiving Victor after review removal");
  const EVENT_REVIEW = "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
  const livingText = "still standing after review";
  const illegalText = "illegal leader for review";
  await db.exec(`
    insert into public.events (id, slug, title, starts_at, ends_at)
    values (
      '${EVENT_REVIEW}',
      'review-wall',
      'REVIEW WALL',
      now() - interval '2 hours',
      now() - interval '1 second'
    );
    insert into public.event_counters (event_id, next_message_number, total_messages, total_reactions)
    values ('${EVENT_REVIEW}', 3, 2, 130)
    on conflict (event_id) do update
      set next_message_number = 3, total_messages = 2, total_reactions = 130;
  `);
  const reviewIllegalIntent = await db.query(
    `
    insert into public.payment_intents (
      event_id, anonymous_user_id, message_text, message_hash,
      amount, currency, network, recipient_wallet, status, expires_at
    ) values (
      $1, gen_random_uuid(), $2, $3, 1, 'USD', 'bsc', $4, 'created', now() + interval '15 minutes'
    ) returning id
    `,
    [EVENT_REVIEW, illegalText, sha256Hex(illegalText), TREASURY],
  );
  const reviewLivingIntent = await db.query(
    `
    insert into public.payment_intents (
      event_id, anonymous_user_id, message_text, message_hash,
      amount, currency, network, recipient_wallet, status, expires_at
    ) values (
      $1, gen_random_uuid(), $2, $3, 1, 'USD', 'bsc', $4, 'created', now() + interval '15 minutes'
    ) returning id
    `,
    [EVENT_REVIEW, livingText, sha256Hex(livingText), TREASURY],
  );
  await db.exec(`
    insert into public.messages (
      event_id, public_number, payment_intent_id, text, text_hash, reaction_count, published_at
    ) values
      (
        '${EVENT_REVIEW}', 1, '${reviewIllegalIntent.rows[0].id}',
        '${illegalText}', '${sha256Hex(illegalText)}', 90, now() - interval '30 minutes'
      ),
      (
        '${EVENT_REVIEW}', 2, '${reviewLivingIntent.rows[0].id}',
        '${livingText}', '${sha256Hex(livingText)}', 40, now() - interval '20 minutes'
      );
    update public.messages
      set removed_at = now(), removal_reason_code = 'abuse', moderation_status = 'removed'
      where event_id = '${EVENT_REVIEW}' and public_number = 1;
    select public.finalize_event_rankings('${EVENT_REVIEW}'::uuid);
  `);
  const reviewRanks = await db.query(`
    select public_number, final_rank
    from public.messages
    where event_id = '${EVENT_REVIEW}'
    order by public_number
  `);
  assert(reviewRanks.rows[0].final_rank == null, "removed leader has no final rank at Finish");
  assert(reviewRanks.rows[1].final_rank === 1, "next living sentence receives final rank #1");
  const reviewMonument = await db.query(`
    select sentence_snapshot, original_public_number
    from public.monument_entries
    where event_id = '${EVENT_REVIEW}'
  `);
  assert(reviewMonument.rows.length === 1, "Finish after removal still carves one Monument sentence");
  assert(reviewMonument.rows[0].original_public_number === 2, "Victor is the living runner-up");
  assert(reviewMonument.rows[0].sentence_snapshot === livingText, "Monument stores the living sentence");

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
