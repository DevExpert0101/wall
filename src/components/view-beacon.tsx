"use client";

import { useEffect } from "react";

/** Counts one view of a sentence (once per visitor per sentence per day, server side). */
export function ViewBeacon({ messageId }: { messageId: string }) {
  useEffect(() => {
    void fetch("/api/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId }),
      keepalive: true,
    }).catch(() => undefined);
  }, [messageId]);
  return null;
}
