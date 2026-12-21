import { chromium, expect } from "@playwright/test";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.js";
import { createApp } from "../server/app.js";
const env = { DEMO_PASSWORD: randomUUID() };
const db = await openDatabase(":memory:", env);
const server = createApp(db, env).listen(0, "127.0.0.1");
await once(server, "listening");
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
  });
  const page = await browser.newPage({
    viewport: { width: 1360, height: 900 },
  });
  page.setDefaultTimeout(4500);
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:" + server.address().port);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "docs/" + name + ".png", fullPage: true });
  };
  async function login(role) {
    await page.getByLabel("Account ID").fill("alpha-" + role);
    await page.locator("[name=password]").fill(env.DEMO_PASSWORD);
    await click("Sign in");
  }
  await page.getByLabel("Account ID").waitFor();
  await shot("login");
  await login("designer");
  for (const n of [1, 2]) {
    await click("Upload brief");
    await page
      .locator("input[type=file]")
      .setInputFiles("samples/alpha-v" + n + ".txt");
    await click("Upload version");
    await page
      .getByText(n === 1 ? "All caught up" : "Pending", { exact: true })
      .waitFor();
  }
  await click("Sign out");
  await login("reviewer");
  await page.getByText("View evidence").first().click();
  await page
    .getByLabel("Review comment")
    .fill("Verified all three changes against the revised brief.");
  await shot("review");
  await click("Approve revision");
  await page.locator("span.Approved").waitFor();
  await click("Sign out");
  await login("marketing");
  await page.getByRole("button", { name: /Alerts/ }).click();
  await expect(page.locator(".change")).toHaveCount(2);
  await shot("alerts");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  console.log("Browser demo passed");
} finally {
  await browser?.close();
  server.close();
  await db.close();
}
