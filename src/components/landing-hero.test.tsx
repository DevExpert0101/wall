import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { LandingHero } from "@/components/landing-hero";
import { monumentCanvasFromEnv } from "@/lib/monument/canvas";
import { sampleMonumentEntry } from "@/lib/monument/sample";
import type { EventSnapshot, PublicMessage } from "@/lib/types";

function event(extra: Partial<EventSnapshot> = {}): EventSnapshot {
  return {
    id: "local",
    slug: "the-wall",
    title: "THE WALL",
    startsAt: "2026-08-16T18:00:00.000Z",
    endsAt: "2026-08-17T18:00:00.000Z",
    archivedAt: null,
    finalizedAt: null,
    phase: "live",
    serverNow: "2026-08-16T20:00:00.000Z",
    totalMessages: 12,
    totalReactions: 40,
    treasuryAddress: null,
    network: "base-sepolia",
    priceUsdc: "1.00",
    editionNumber: 1,
    ...extra,
  };
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ phase: "live", serverNow: "2026-08-16T20:00:00.000Z" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("landing event states", () => {
  it("shows opening time, concept, remind, and share before the wall opens", () => {
    render(
      <LandingHero
        event={event({
          phase: "upcoming",
          serverNow: "2026-08-16T12:00:00.000Z",
          totalMessages: 0,
          totalReactions: 0,
        })}
      />,
    );
    expect(screen.getByText(/opens august 16, 2026/i)).toBeInTheDocument();
    expect(screen.getByText(/the sentence with the most 🔥/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /remind me/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /watch the wall/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /share the opening/i })).toBeInTheDocument();
    expect(screen.getByText(/the waiting room is open/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Wall totals")).toHaveTextContent("Soon");
    expect(screen.queryByRole("button", { name: /leave your mark/i })).not.toBeInTheDocument();
  });

  it("carves the steward's title for this Wall, or THE WALL by default (ISSUE-024)", () => {
    const custom = render(<LandingHero event={event({ title: "THE LAST WORD" })} />);
    expect(screen.getByRole("heading", { level: 1, name: "THE LAST WORD" })).toBeInTheDocument();
    custom.unmount();
    render(<LandingHero event={event({ title: "" })} />);
    expect(screen.getByRole("heading", { level: 1, name: /the\s*wall/i })).toBeInTheDocument();
  });

  it("treats a blank live wall as the first hundred, not empty failure", () => {
    render(
      <LandingHero
        event={event({
          totalMessages: 0,
          totalReactions: 0,
        })}
      />,
    );
    expect(screen.getByText(/the wall has just opened/i)).toBeInTheDocument();
    expect(screen.getByText(/you could be one of the first 100 voices/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /leave your mark — \$1/i })).toBeInTheDocument();
    expect(screen.queryByText(/thousands of viewers/i)).not.toBeInTheDocument();
  });

  it("carves a newly sealed Victor onto the hero tablet", async () => {
    const canvas = monumentCanvasFromEnv();
    const existing = sampleMonumentEntry({
      id: "m1",
      monumentNumber: 1,
      text: "Call your mother.",
      sentenceSnapshot: "Call your mother.",
    });
    const winner = sampleMonumentEntry({
      id: "m14",
      monumentNumber: 14,
      text: "The night bus stayed.",
      sentenceSnapshot: "The night bus stayed.",
    });
    vi.mocked(fetch).mockImplementation((url) => {
      if (String(url).includes("/api/monument")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [existing, winner],
              sealedCount: 2,
              capacity: null,
              canvas,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ phase: "archived", serverNow: "2026-08-17T18:00:00.000Z" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    render(
      <LandingHero
        event={event({
          phase: "archived",
          endsAt: "2026-08-16T20:00:00.000Z",
          serverNow: "2026-08-17T18:00:00.000Z",
        })}
        monument={{
          entries: [existing],
          sealedCount: 1,
          capacity: null,
          canvas,
        }}
      />,
    );
    expect(screen.getByLabelText("The latest Victor")).toHaveTextContent(/call your mother/i);
    await waitFor(() => {
      expect(screen.getByLabelText("The latest Victor")).toHaveTextContent(/the night bus stayed/i);
    });
    expect(document.querySelector(".victor-tablet.is-carving")).toBeTruthy();
  });

  it("shows the newest living Victor large, with its Wall, number and 🔥", () => {
    const canvas = monumentCanvasFromEnv();
    const older = sampleMonumentEntry({ id: "m1", monumentNumber: 1, text: "Call your mother." });
    const newest = sampleMonumentEntry({
      id: "m2",
      monumentNumber: 2,
      editionNumber: 2,
      originalPublicNumber: 4,
      finalReactionCount: 67,
      text: "If you are reading this in fifty years, I drove a night bus and I liked the quiet.",
    });
    const removed = sampleMonumentEntry({ id: "m3", monumentNumber: 3, isRemoved: true, text: "[removed]" });
    render(
      <LandingHero
        event={event()}
        monument={{ entries: [older, newest, removed], sealedCount: 3, capacity: null, canvas }}
      />,
    );
    const tablet = screen.getByLabelText("The latest Victor");
    expect(tablet).toHaveTextContent(/night bus/i);
    expect(tablet).toHaveTextContent(/victor of the wall №002/i);
    expect(tablet).toHaveTextContent(/#000004/);
    expect(tablet).toHaveTextContent(/67 🔥/);
    expect(tablet).not.toHaveTextContent(/call your mother|removed/i);
    expect(screen.getByRole("link", { name: /every victor/i })).toHaveAttribute("href", "/monument");
    expect(document.querySelector("video")).toBeNull();
  });

  it("keeps a place ready for the first Victor before any Wall is sealed", () => {
    render(<LandingHero event={event()} />);
    expect(screen.getByLabelText("The Victor's stone")).toHaveTextContent(
      /the first victor's sentence will be carved here/i,
    );
  });

  it("keeps the lower totals in lockstep with the live pulse", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            phase: "live",
            serverNow: "2026-08-16T20:00:00.000Z",
            totalMessages: 19,
            totalReactions: 405,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );
    render(
      <LandingHero
        event={event({
          phase: "upcoming",
          serverNow: "2026-08-16T12:00:00.000Z",
          totalMessages: 0,
          totalReactions: 0,
        })}
      />,
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Wall totals")).toHaveTextContent("19");
      expect(screen.getByLabelText("Wall totals")).toHaveTextContent("405");
    });
    expect(screen.getByLabelText("Wall totals")).toHaveTextContent("Open");
  });

  it("explains the product in the first screen while live", () => {
    render(<LandingHero event={event()} />);
    expect(screen.getByRole("heading", { level: 1, name: /the\s*wall/i })).toBeInTheDocument();
    expect(screen.getByText(/one day · one dollar · one sentence/i)).toBeInTheDocument();
    expect(screen.getByText(/anyone can write one sentence for \$1/i)).toBeInTheDocument();
    expect(screen.getByText(/the sentence with the most 🔥/i)).toBeInTheDocument();
    expect(screen.getByText(/today's wall is open/i)).toBeInTheDocument();
    expect(screen.getAllByText("12").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText("Wall totals")).toHaveTextContent("12");
    expect(screen.getByLabelText("Wall totals")).toHaveTextContent("40");
    expect(screen.getByLabelText("Wall totals")).toHaveTextContent("Open");
    expect(screen.getByRole("button", { name: /leave your mark — \$1/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /watch the wall/i })).toBeInTheDocument();
    expect(screen.getByText(/reading is free/i)).toBeInTheDocument();
    expect(screen.queryByText(/usdc/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bbase\b/i)).not.toBeInTheDocument();
  });

  it("puts today's leader next to the $1 action", () => {
    const featured: PublicMessage = {
      id: "m-4",
      eventId: "local",
      publicNumber: 4,
      text: "If you are reading this in fifty years, I drove a night bus and I liked the quiet.",
      isRemoved: false,
      reactionCount: 67,
      publishedAt: "2026-08-16T16:00:00.000Z",
      finalRank: null,
    };
    render(<LandingHero event={event()} featured={featured} />);
    expect(screen.getByText(/leading today/i)).toBeInTheDocument();
    expect(screen.getByText(/fifty years/i)).toBeInTheDocument();
    expect(screen.getByText(/the wall №001 · message #000004 · 67 🔥/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /leave your mark — \$1/i })).toBeInTheDocument();
    expect(screen.queryByText(/sample composition/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/usdc/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bbase\b/i)).not.toBeInTheDocument();
  });

  it("raises the remaining-time notice in the final hour", () => {
    render(
      <LandingHero
        event={event({
          endsAt: "2026-08-16T20:45:00.000Z",
          serverNow: "2026-08-16T20:00:00.000Z",
        })}
      />,
    );
    expect(screen.getByText("45 MINUTES REMAIN.")).toBeInTheDocument();
    expect(screen.getByText(/the last hour is open/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /leave your mark/i })).toBeInTheDocument();
  });

  it("uses a dedicated last-minute countdown", () => {
    render(
      <LandingHero
        event={event({
          endsAt: "2026-08-16T20:00:40.000Z",
          serverNow: "2026-08-16T20:00:00.000Z",
        })}
      />,
    );
    expect(screen.getByText("40 SECONDS REMAIN.")).toBeInTheDocument();
    expect(screen.getByText(/the wall closes now/i)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /final seconds/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /leave your mark/i })).toBeInTheDocument();
    expect(document.querySelector("audio")).toBeNull();
  });

  it("shows each of the last ten seconds as a single number", () => {
    render(
      <LandingHero
        event={event({
          endsAt: "2026-08-16T20:00:08.000Z",
          serverNow: "2026-08-16T20:00:00.000Z",
        })}
      />,
    );
    expect(screen.getByText("8 SECONDS REMAIN.")).toBeInTheDocument();
    expect(document.querySelector("[data-presentation='final-seconds']")).toBeTruthy();
    expect(document.querySelector(".countdown-final-seconds")?.textContent).toBe("8");
    expect(screen.getByRole("button", { name: /leave your mark/i })).toBeInTheDocument();
  });

  it("freezes at zero with the close monument and no archive door", () => {
    render(
      <LandingHero
        event={event({
          phase: "finalizing",
          endsAt: "2026-08-16T20:00:00.000Z",
          serverNow: "2026-08-16T20:00:00.000Z",
          totalMessages: 428193,
        })}
      />,
    );
    expect(screen.getByText(/the wall №001 has closed/i)).toBeInTheDocument();
    expect(screen.getByText("428,193 PEOPLE SPOKE.")).toBeInTheDocument();
    expect(screen.getByText(/no one can add another word/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /enter the archive/i })).not.toBeInTheDocument();
    expect(screen.getByText(/final ranks are not public yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /leave your mark/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /final seconds/i })).not.toBeInTheDocument();
    expect(document.querySelector(".monument-sentence")).toBeNull();
  });

  it("does not reopen from a delayed live snapshot after the clock has closed", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ phase: "live", serverNow: "2026-08-16T20:00:02.000Z" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    render(
      <LandingHero
        event={event({
          phase: "finalizing",
          endsAt: "2026-08-16T20:00:00.000Z",
          serverNow: "2026-08-16T20:00:01.000Z",
          totalMessages: 12,
        })}
      />,
    );
    expect(screen.getByText(/the wall №001 has closed/i)).toBeInTheDocument();
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/api/event"))).toBe(true);
    });
    expect(screen.getByText(/the wall №001 has closed/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /leave your mark/i })).not.toBeInTheDocument();
  });

  it("leaves a sealed Wall when the next day is already live", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            phase: "live",
            serverNow: "2026-08-16T21:00:00.000Z",
            startsAt: "2026-08-16T20:50:00.000Z",
            endsAt: "2026-08-16T21:50:00.000Z",
            editionNumber: 6,
            totalMessages: 0,
            totalReactions: 0,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );
    render(
      <LandingHero
        event={event({
          phase: "archived",
          editionNumber: 5,
          endsAt: "2026-08-16T20:00:00.000Z",
          startsAt: "2026-08-16T19:00:00.000Z",
          serverNow: "2026-08-16T20:10:00.000Z",
          totalMessages: 20,
        })}
      />,
    );
    expect(screen.getByText(/the wall №005 has closed/i)).toBeInTheDocument();
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /leave your mark/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/the wall №005 has closed/i)).not.toBeInTheDocument();
  });
});
