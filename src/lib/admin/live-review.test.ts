import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAdminEventControl } from "@/lib/admin/event-control";
import * as events from "@/lib/data/event";
import { currentSimulatedEvent } from "@/lib/data/simulation";
import * as environment from "@/lib/env";
import * as audit from "@/lib/ops/audit";
import * as database from "@/lib/supabase/admin";
import * as archive from "@/lib/archive/seal";
import type { EventSnapshot } from "@/lib/types";

const wall: EventSnapshot = {
  ...currentSimulatedEvent(),
  id: "wall-one",
  phase: "finalizing",
  editionNumber: 1,
  totalMessages: 0,
  startsAt: "2020-01-01T00:00:00.000Z",
  endsAt: "2020-01-02T00:00:00.000Z",
};

const next: EventSnapshot = { ...wall, id: "wall-two", phase: "live", editionNumber: 2 };

function mockLiveControl(current: EventSnapshot) {
  vi.spyOn(environment, "isSimulation").mockReturnValue(false);
  vi.spyOn(environment, "hasSupabaseConfig").mockReturnValue(true);
  vi.spyOn(events, "loadEventSnapshot").mockResolvedValue(current);
  vi.spyOn(events, "getEventOps").mockResolvedValue({ publishEnabled: true, reactEnabled: true, strictBot: false });
  vi.spyOn(events, "readEventConfiguration").mockResolvedValue({});
  vi.spyOn(audit, "recordAdminOpsAction").mockResolvedValue(undefined);
  const insert = vi.fn(async () => ({ error: null }));
  const rpc = vi.fn(async () => ({ error: null }));
  vi.spyOn(database, "createServiceSupabase").mockReturnValue({
    from: () => ({ insert }),
    rpc,
  } as unknown as ReturnType<typeof database.createServiceSupabase>);
  return { insert, rpc };
}

afterEach(() => vi.restoreAllMocks());

describe("keeping an empty earlier Wall under review", () => {
  it("opens another Wall without finalizing the empty first edition", async () => {
    const { insert, rpc } = mockLiveControl(wall);
    vi.mocked(events.loadEventSnapshot).mockResolvedValueOnce(wall).mockResolvedValueOnce(next);
    await expect(applyAdminEventControl({
      action: "openNext",
      leaveEmptyWallInReview: true,
    })).resolves.toMatchObject({ editionNumber: 2, phase: "live", publishEnabled: true });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("keeps the normal review requirement when the closed Wall has engravings", async () => {
    const { insert } = mockLiveControl({ ...wall, totalMessages: 1 });
    await expect(applyAdminEventControl({
      action: "openNext",
      leaveEmptyWallInReview: true,
    })).rejects.toMatchObject({ status: 409 });
    expect(insert).not.toHaveBeenCalled();
  });

  it("uses the reviewed edition for the archive seal while a later Wall is live", async () => {
    const { rpc } = mockLiveControl(next);
    const sealed = { ...wall, phase: "archived" as const, archiveHash: "hash", merkleRoot: "root" };
    vi.spyOn(events, "loadEditionSnapshot")
      .mockResolvedValueOnce(wall).mockResolvedValueOnce(sealed).mockResolvedValueOnce(sealed);
    const seal = vi.spyOn(archive, "sealFinalizedEdition").mockImplementation(async () => {
      return {} as Awaited<ReturnType<typeof archive.sealFinalizedEdition>>;
    });
    await expect(applyAdminEventControl({
      action: "finish",
      reviewEdition: 1,
      confirm: true,
      confirmText: "FINISH",
    })).resolves.toMatchObject({ editionNumber: 1, phase: "archived" });
    expect(rpc).toHaveBeenCalledWith("finalize_event_rankings", { p_event_id: wall.id });
    expect(seal).toHaveBeenCalledWith(sealed);
    expect(vi.mocked(events.loadEditionSnapshot).mock.calls).toEqual([[1], [1], [1]]);
  });
});
