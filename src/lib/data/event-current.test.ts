import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Supabase-mode coverage for picking the current Wall (wiki ISSUE-001) and for
 * surfacing finalize failures from admin Finish (wiki ISSUE-003).
 */

type Row = Record<string, unknown>;

const db = {
  events: [] as Row[],
  event_counters: [] as Row[],
  admin_ops_actions: [] as Row[],
  rpcError: null as { message: string } | null,
  rpcCalls: [] as string[],
};

function tableRows(table: string): Row[] {
  const store = db as unknown as Record<string, Row[]>;
  store[table] ??= [];
  return store[table];
}

function query(table: string) {
  let rows = [...tableRows(table)];
  let pendingUpdate: Row | null = null;
  const builder = {
    select: () => builder,
    insert: (row: Row) => {
      const all = tableRows(table);
      const inserted: Row = { id: `${table}-${all.length + 1}`, ...row };
      if (table === "events") {
        inserted.edition_number = Math.max(0, ...all.map((r) => Number(r.edition_number))) + 1;
        inserted.id = `event-${inserted.edition_number}`;
        inserted.finalized_at ??= null;
        inserted.archived_at ??= null;
      }
      all.push(inserted);
      rows = [inserted];
      return builder;
    },
    update: (patch: Row) => {
      pendingUpdate = patch;
      return builder;
    },
    then: (resolve: (value: { data: unknown; error: null }) => unknown) => {
      if (pendingUpdate) for (const row of rows) Object.assign(row, pendingUpdate);
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    },
    eq: (col: string, value: unknown) => {
      rows = rows.filter((row) => row[col] === value);
      return builder;
    },
    is: (col: string, value: unknown) => {
      rows = rows.filter((row) => (row[col] ?? null) === value);
      return builder;
    },
    gt: (col: string, value: string) => {
      rows = rows.filter((row) => String(row[col]) > value);
      return builder;
    },
    order: (col: string, opts: { ascending: boolean }) => {
      rows.sort((a, b) => {
        const d = Number(a[col]) - Number(b[col]);
        return opts.ascending ? d : -d;
      });
      return builder;
    },
    limit: (n: number) => {
      rows = rows.slice(0, n);
      return builder;
    },
    maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
    single: async () => ({ data: rows[0] ?? null, error: rows[0] ? null : { message: "none" } }),
  };
  return builder;
}

vi.mock("@/lib/supabase/admin", () => ({
  createServiceSupabase: () => ({
    from: (table: string) => query(table),
    rpc: async (name: string) => {
      db.rpcCalls.push(name);
      return { data: null, error: db.rpcError };
    },
  }),
}));

const HOUR = 3_600_000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

function edition(n: number, fields: Partial<Row>): Row {
  return {
    id: `event-${n}`,
    slug: n === 1 ? "the-wall" : `the-wall-${n}`,
    title: "THE WALL",
    edition_number: n,
    archived_at: null,
    finalized_at: null,
    ...fields,
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("NEXT_PUBLIC_SIMULATE_LIVE", "false");
  vi.stubEnv("NEXT_PUBLIC_EVENT_SLUG", "the-wall");
  db.events = [];
  db.event_counters = [];
  db.admin_ops_actions = [];
  db.rpcError = null;
  db.rpcCalls = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const sealedEditionOne = () =>
  edition(1, {
    starts_at: iso(-72 * HOUR),
    ends_at: iso(-48 * HOUR),
    finalized_at: iso(-47 * HOUR),
    archived_at: iso(-47 * HOUR),
  });

describe("current Wall in Supabase mode", () => {
  it("keeps edition 2 current after its clock runs out, awaiting Finish", async () => {
    db.events = [
      sealedEditionOne(),
      edition(2, { starts_at: iso(-25 * HOUR), ends_at: iso(-1 * HOUR) }),
    ];
    const { loadEventSnapshot } = await import("@/lib/data/event");
    const event = await loadEventSnapshot("the-wall");
    expect(event.editionNumber).toBe(2);
    expect(event.phase).toBe("finalizing");
  });

  it("shows the newest sealed Wall, not edition 1, after edition 2 is sealed", async () => {
    db.events = [
      sealedEditionOne(),
      edition(2, {
        starts_at: iso(-25 * HOUR),
        ends_at: iso(-1 * HOUR),
        finalized_at: iso(-0.5 * HOUR),
        archived_at: iso(-0.5 * HOUR),
      }),
    ];
    const { loadEventSnapshot } = await import("@/lib/data/event");
    const event = await loadEventSnapshot("the-wall");
    expect(event.editionNumber).toBe(2);
    expect(event.phase).toBe("archived");
  });

  it("picks an upcoming next Wall once it has been opened", async () => {
    db.events = [sealedEditionOne(), edition(2, { starts_at: iso(HOUR), ends_at: iso(25 * HOUR) })];
    const { loadEventSnapshot } = await import("@/lib/data/event");
    expect((await loadEventSnapshot("the-wall")).phase).toBe("upcoming");
  });
});

describe("admin Finish in Supabase mode", () => {
  it("finalizes edition 2 and stops with a clear error when the Monument is full", async () => {
    db.events = [
      sealedEditionOne(),
      edition(2, { starts_at: iso(-25 * HOUR), ends_at: iso(-1 * HOUR) }),
    ];
    db.rpcError = { message: "monument_capacity_reached" };
    const { applyAdminEventControl } = await import("@/lib/admin/event-control");
    await expect(
      applyAdminEventControl({ action: "finish", confirm: true, confirmText: "FINISH" }),
    ).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/Monument is full/) });
    expect(db.rpcCalls).toEqual(["finalize_event_rankings"]);
  });

  it("does not try to seal when finalize fails for any other reason", async () => {
    db.events = [edition(1, { starts_at: iso(-25 * HOUR), ends_at: iso(-1 * HOUR) })];
    db.rpcError = { message: "connection reset" };
    const { applyAdminEventControl } = await import("@/lib/admin/event-control");
    await expect(
      applyAdminEventControl({ action: "finish", confirm: true, confirmText: "FINISH" }),
    ).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/Nothing was sealed/) });
  });
});

describe("start and openNext keep the theme (ISSUE-008)", () => {
  it("opens a Christmas event for one week when no duration is supplied", async () => {
    db.events = [sealedEditionOne()];
    const { applyAdminEventControl } = await import("@/lib/admin/event-control");
    const next = await applyAdminEventControl({ action: "openNext", title: "Christmas Wall", themeSlug: "christmas" });
    const row = db.events.find((event) => event.edition_number === 2)!;
    expect(row.theme_slug).toBe("christmas");
    expect(Date.parse(row.ends_at) - Date.parse(row.starts_at)).toBe(168 * HOUR);
    expect(next.title).toBe("Christmas Wall");
  });

  it("openNext writes the theme fields and a future Opens time onto the new Wall", async () => {
    db.events = [sealedEditionOne()];
    const opens = iso(2 * HOUR);
    const { applyAdminEventControl } = await import("@/lib/admin/event-control");
    const next = await applyAdminEventControl({
      action: "openNext",
      title: "DAY TWO",
      themeQuestion: "What would you keep?",
      themeDescription: "One sentence, kept forever.",
      startsAt: opens,
      durationMinutes: 60,
    });
    const row = db.events.find((r) => r.edition_number === 2)!;
    expect(row.theme_question).toBe("What would you keep?");
    expect(row.theme_description).toBe("One sentence, kept forever.");
    expect(row.starts_at).toBe(opens);
    expect(next.phase).toBe("upcoming");
  });

  it("openNext with a past Opens time starts now", async () => {
    db.events = [sealedEditionOne()];
    const { applyAdminEventControl } = await import("@/lib/admin/event-control");
    await applyAdminEventControl({
      action: "openNext",
      startsAt: iso(-72 * HOUR),
      durationMinutes: 60,
    });
    const row = db.events.find((r) => r.edition_number === 2)!;
    expect(Math.abs(Date.parse(String(row.starts_at)) - Date.now())).toBeLessThan(60_000);
  });

  it("start on an upcoming Wall writes the theme fields", async () => {
    db.events = [edition(1, { starts_at: iso(HOUR), ends_at: iso(25 * HOUR) })];
    const { applyAdminEventControl } = await import("@/lib/admin/event-control");
    await applyAdminEventControl({
      action: "start",
      themeQuestion: "Say it once.",
      themeDescription: "",
      durationMinutes: 60,
    });
    expect(db.events[0].theme_question).toBe("Say it once.");
    expect(db.events[0].theme_description).toBeNull();
  });
});
