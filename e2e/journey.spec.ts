import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/**
 * The whole product promise in one browser run, in local simulation only:
 * one day, one dollar (practice payment), one sentence, sealed forever.
 *
 * steward starts the Wall → a visitor publishes and keeps the Wall Key →
 * 🔥 → steward closes (CLOSE) and finishes (FINISH) → the archive verifies and
 * its download hashes to the fingerprint → the Victor is on the Monument →
 * the author claims → the next Wall opens → the old Wall is still claimable.
 *
 * It mutates the local Wall, so it never runs against Supabase or production.
 */

const SENTENCE = `Journey ${Date.now().toString(36)}: one sentence, sealed forever.`;
const ADMIN_EMAIL = process.env.ADMIN_LOCAL_EMAIL || "admin@thewall.local";
const ADMIN_PASSWORD = process.env.ADMIN_LOCAL_PASSWORD || "thewall-local-admin";

test.describe.configure({ mode: "serial" });

async function adminSignIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel(/email/i).fill(ADMIN_EMAIL);
  await page.getByLabel(/password/i).fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: /^enter$/i }).click();
  await page.waitForURL(/\/admin(?!\/login)/);
}

async function adminEvent(page: Page, body: Record<string, unknown>) {
  const res = await page.request.patch("/api/admin/event", { data: body });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()) as { event?: { phase?: string } };
}

test("one day, one sentence, sealed forever", async ({ page, browser }) => {
  test.setTimeout(180_000);

  const session = await page.request.post("/api/session", { data: {} });
  test.skip(!(await session.json()).simulation, "journey runs only in local simulation");

  // Steward: a clean Wall that is live now.
  await adminSignIn(page);
  await page.goto("/admin/wall");
  const live = await page.request.get("/api/event").then((r) => r.json());
  if (live.phase === "archived") {
    await adminEvent(page, { action: "openNext", title: "THE WALL" });
  } else if (live.phase === "upcoming") {
    await page.getByRole("button", { name: /start this wall/i }).click();
  }
  await expect.poll(async () => (await page.request.get("/api/event").then((r) => r.json())).phase).toBe("live");

  // Visitor: leave a mark with the practice payment and keep the Wall Key.
  await page.goto("/");
  await page.getByRole("button", { name: /leave your mark/i }).first().click();
  await page.getByLabel(/your sentence/i).fill(SENTENCE);
  await page.getByRole("button", { name: /^preview$/i }).click();
  await page.getByRole("button", { name: /^continue$/i }).click();
  const saveKey = page.getByRole("heading", { name: /save your wall key/i });
  await expect(saveKey).toBeVisible();
  await expect(page.getByText(/practice mode/i)).toBeVisible();
  const keyText = (await page.locator("body").innerText()).match(/\b[0-9A-Z]{4}(?:-[0-9A-Z]{4}){3}\b/);
  expect(keyText, "the Wall Key is shown before paying").not.toBeNull();
  const wallKey = keyText![0];
  await page.getByLabel(/i saved my wall key/i).check();
  await page.getByRole("button", { name: /pay \$1/i }).click();
  await expect(page.getByText("YOU ARE ON THE WALL.")).toBeVisible({ timeout: 30_000 });

  const mine = await page.request
    .get(`/api/messages?sort=new&limit=50`)
    .then((r) => r.json())
    .then((d: { messages: { id: string; publicNumber: number; text: string }[] }) =>
      d.messages.find((m) => m.text === SENTENCE),
    );
  expect(mine, "the sentence is on the live Wall").toBeTruthy();

  // The author sees their own mark (no 🔥 on it). A second visitor gives the 🔥.
  await page.goto(`/message/${mine!.publicNumber}`);
  await expect(page.getByText(/your mark/i).first()).toBeVisible();
  const stranger = await browser.newContext();
  const reader = await stranger.newPage();
  await reader.goto(`/message/${mine!.publicNumber}`);
  await expect(reader.locator("h1.message-exhibit-text")).toContainText(SENTENCE);
  await reader.getByRole("button", { name: /react with fire/i }).first().click();
  await expect(reader.getByRole("button", { name: /already reacted with fire/i }).first()).toBeVisible();
  await stranger.close();

  // Steward: close for review (typed CLOSE), then finish (typed FINISH).
  await page.goto("/admin/wall");
  await page.getByRole("button", { name: /close for review/i }).first().click();
  await page.getByLabel(/type close/i).fill("CLOSE");
  await page.getByRole("button", { name: /close for review/i }).last().click();
  await expect.poll(async () => (await page.request.get("/api/event").then((r) => r.json())).phase).toBe("finalizing");
  await page.reload();
  await page.getByRole("button", { name: /finish this wall/i }).click();
  await page.getByLabel(/type finish/i).fill("FINISH");
  await page.getByRole("button", { name: /disclose results/i }).click();
  await expect.poll(async () => (await page.request.get("/api/event").then((r) => r.json())).phase).toBe("archived");

  const sealed = await page.request.get("/api/event").then((r) => r.json());
  const edition: number = sealed.editionNumber;
  expect(sealed.archiveHash).toMatch(/^[0-9a-f]{64}$/);

  // Archive: the seal verifies and the public file hashes to the fingerprint.
  await page.goto(`/archive/${edition}/verify`);
  await expect(page.getByText("Verified archive")).toBeVisible();
  const download = await page.request.get(`/archive/${edition}/download`);
  const bytes = await download.body();
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(sealed.archiveHash);
  expect(bytes.toString("utf8")).toContain(SENTENCE);

  // Claim: the Wall Key proves authorship of the sealed sentence.
  await page.goto(`/claim/${mine!.publicNumber}`);
  await page.getByPlaceholder("7K9P-X4MF-82QH-K3R2").fill(wallKey);
  await page.getByRole("button", { name: /verify ownership/i }).click();
  await expect(page.getByText("Ownership verified. Payment is not your name.")).toBeVisible();

  // The next Wall opens; the sealed Wall stays verifiable and claimable.
  await adminEvent(page, { action: "openNext", title: "THE WALL" });
  await expect.poll(async () => (await page.request.get("/api/event").then((r) => r.json())).editionNumber).toBe(
    edition + 1,
  );
  await page.goto(`/archive/${edition}/verify`);
  await expect(page.getByText("Verified archive")).toBeVisible();
  await page.goto(`/claim/${mine!.publicNumber}?edition=${edition}`);
  await page.getByPlaceholder("7K9P-X4MF-82QH-K3R2").fill(wallKey);
  await page.getByRole("button", { name: /verify ownership/i }).click();
  await expect(page.getByText("Ownership verified. Payment is not your name.")).toBeVisible();
});
