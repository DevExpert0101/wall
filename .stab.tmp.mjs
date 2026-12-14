import { chromium } from "@playwright/test";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
let loads = 0;
page.on("request", (r) => { if (r.url().includes("/api/messages?")) loads++; });
await page.goto("http://localhost:3000/", { waitUntil: "networkidle", timeout: 180000 }).catch(() => {});
await page.waitForTimeout(2500);
// positions of the stones in view, on screen, as background pages keep arriving
const snap = () => page.evaluate(() => {
  const out = {};
  for (const el of document.querySelectorAll(".home-wall-plane [data-key]")) {
    const r = el.getBoundingClientRect();
    if (r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight) out[el.getAttribute("data-key")] = [Math.round(r.left), Math.round(r.top)];
  }
  return out;
});
const a = await snap();
const l0 = loads;
await page.waitForTimeout(9000);
const b = await snap();
let same = 0, moved = 0, gone = 0;
for (const [k, [x, y]] of Object.entries(a)) {
  if (!b[k]) { gone++; continue; }
  if (Math.abs(b[k][0] - x) < 3 && Math.abs(b[k][1] - y) < 3) same++; else moved++;
}
console.log(`pages loaded while watching: ${loads - l0}; stones in view: ${Object.keys(a).length}; stayed: ${same}, moved: ${moved}, gone: ${gone}`);
console.log("total stones now:", await page.evaluate(() => document.querySelectorAll(".home-wall-plane [data-key]").length), "errors:", JSON.stringify(errors));
await browser.close();
