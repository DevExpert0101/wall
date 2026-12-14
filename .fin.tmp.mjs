import { chromium } from "@playwright/test";
const [,, outDir] = process.argv;
const browser = await chromium.launch();
for (const vp of [{ width: 1600, height: 900 }, { width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto("http://localhost:3000/", { waitUntil: "networkidle", timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${outDir}/final-${vp.width}.png` });
  if (vp.width > 500) {
    await page.getByRole("button", { name: /Showing:/ }).click();
    await page.getByRole("menuitemradio", { name: /Random/ }).click();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${outDir}/final-random.png` });
  }
  await page.close();
}
await browser.close();
console.log("ok");
