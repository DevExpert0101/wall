"use client";

import { useState, type FormEvent } from "react";
import { AdminLaunchOps } from "@/components/admin/launch-ops";
import { adminFetch } from "@/components/admin/request";
import { AdminAlert, AdminPageHeader } from "@/components/admin/ui";
import { useAdminOverview } from "@/components/admin/use-overview";
import { AdminWallControls } from "@/components/admin/wall-controls";
import type { AdminOverview } from "@/lib/admin/types";

export function AdminWallDesk({ initial }: { initial: AdminOverview }) {
  const { overview, error, setError, refresh } = useAdminOverview(initial);
  const [reviewEdition, setReviewEdition] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [reviewResult, setReviewResult] = useState("");
  const [reviewing, setReviewing] = useState(false);

  async function finishEarlierWall(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewing(true);
    setReviewResult("");
    setError(null);
    try {
      const { ok, data } = await adminFetch("/api/admin/event", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "finish",
          reviewEdition: Number(reviewEdition),
          confirm: true,
          confirmText,
        }),
      });
      if (!ok) {
        setError(data.error ?? "Could not finish the earlier Wall.");
        return;
      }
      setReviewResult(`Wall #${reviewEdition} was sealed.`);
      setConfirmText("");
      await refresh();
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div className="admin-stack">
      <AdminPageHeader kicker="This Wall" title="Configure the live day">
        Start, time, and name the stone here. Emergency switches pause writes
        without moving the deadline.
      </AdminPageHeader>
      <AdminAlert error={error} />
      <AdminWallControls
        key={`${overview.config.editionNumber}-${overview.config.phase}-${overview.config.startsAt}`}
        config={overview.config}
        simulation={overview.simulation}
        onError={setError}
        onSaved={refresh}
      />
      {!overview.simulation && overview.config.editionNumber > 1 ? (
        <details className="inscribe p-4">
          <summary className="cursor-pointer">Finish an earlier Wall</summary>
          <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => void finishEarlierWall(event)}>
            <label>
              Wall number
              <input type="number" min={1} max={overview.config.editionNumber - 1} required
                className="field mt-1 block" value={reviewEdition}
                onChange={(event) => setReviewEdition(event.target.value)} />
            </label>
            <label>
              Type FINISH to seal it permanently
              <input className="field mt-1 block" value={confirmText} autoComplete="off"
                onChange={(event) => setConfirmText(event.target.value)} />
            </label>
            <button type="submit" className="btn btn-line"
              disabled={reviewing || !reviewEdition || confirmText.trim().toUpperCase() !== "FINISH"}>
              Seal earlier Wall
            </button>
          </form>
          {reviewResult ? <p className="mt-2 text-sm" role="status">{reviewResult}</p> : null}
        </details>
      ) : null}
      <AdminLaunchOps
        config={overview.config}
        ops={overview.ops}
        audit={overview.opsAudit}
        onError={setError}
        onSaved={refresh}
      />
    </div>
  );
}
