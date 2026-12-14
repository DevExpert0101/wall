"use client";

export const ADMIN_NETWORK_ERROR = "Network failure. Check the connection and try again.";

export type AdminResponse = {
  ok: boolean;
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each panel reads its own response shape
  data: any;
};

/**
 * fetch for the admin console that never rejects (ISSUE-013). A network failure
 * or a non-JSON body becomes `{ ok: false }` with an `error` the panel can show.
 */
export async function adminFetch(input: string, init?: RequestInit): Promise<AdminResponse> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    return { ok: false, status: 0, data: { error: ADMIN_NETWORK_ERROR } };
  }
  const data = await res.json().catch(() => null);
  if (data === null || typeof data !== "object") {
    return {
      ok: false,
      status: res.status,
      data: { error: res.ok ? "The server sent an unreadable reply." : `Request failed (${res.status}).` },
    };
  }
  return { ok: res.ok, status: res.status, data };
}
