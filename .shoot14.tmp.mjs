import { chromium } from "@playwright/test";
const [,, outDir] = process.argv;
const browser = await chromium.launch();
for (const scheme of ["light", "dark"]) {
  for (const [name, vp] of [["desk", { width: 1440, height: 900 }], ["mob", { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport: vp, colorScheme: scheme });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:3000/", { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${outDir}/${scheme}-${name}.png` });
    const blanks = await page.locator("svg .engraved-block.is-blank").count();
    console.log(scheme, name, "blank stones:", blanks, "errors:", JSON.stringify(errors));
    await page.close();
  }
}
await browser.close();
