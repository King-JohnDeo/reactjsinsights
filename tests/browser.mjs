import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
const url = "http://127.0.0.1:3489";
const dev = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    "3489",
  ],
  {
    env: {
      ...process.env,
      PG_ORIGIN: url,
      PG_DEMO: "1",
      PG_BROWSER_DB: "1",
      PG_AI: "off",
    },
    stdio: "inherit",
  },
);
let browser;
try {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 300));
    if (
      await fetch(url + "/")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.log(e.message));
  const click = (name) => (
    console.log(name),
    page.getByRole("button", { name, exact: true }).first().click()
  );
  await page.goto(url + "/contact");
  await page.getByRole("heading", { name: "Send us a message" }).waitFor();
  await page.getByLabel("Name").fill("Demo");
  await page.getByLabel("Email").fill("demo@example.com");
  await page.getByLabel("Message").fill("Local test");
  await page.goto(url);
  await click("Get verification code");
  await page.getByLabel("Verification code").waitFor();
  const code = (await page.locator("small").first().innerText()).match(
    /OTP (\d+)/,
  )?.[1];
  await page.getByLabel("Verification code").fill(code);
  await click("Verify and sign in");
  await click("Rooms");
  await page
    .locator(".floor-select b")
    .getByText("Ground floor", { exact: true })
    .waitFor();
  await click("Next floor");
  if ((await page.locator(".room-floor:visible").count()) !== 1)
    throw Error("Expected one visible floor");
  await page.getByRole("button", { name: /Choose floor/ }).click();
  await page.getByRole("option", { name: /Second floor/ }).click();
  if (await page.evaluate(() => document.documentElement.scrollWidth > 390))
    throw Error("Horizontal overflow");
  await page.locator(".Available:visible").first().click();
  await page
    .getByRole("dialog", { name: "Add guest" })
    .locator('[aria-current="step"]')
    .filter({ hasText: "Details" })
    .waitFor();
  await click("Cancel");
  await click("Home");
  const collections = page.getByRole("heading", {
    name: "Rent collections",
    exact: true,
  });
  for (const tab of ["Payments", "Rooms"]) {
    await click(tab);
    if (await collections.count()) throw Error("Rent collections outside Home");
    await click("Home");
    await collections.waitFor();
    if ((await collections.count()) !== 1)
      throw Error("Duplicate rent collections");
  }
  await page.waitForFunction(() => window.scrollY === 0);
  await page.screenshot({ path: "/private/tmp/pg-mobile.png" });
  const api = async (action) =>
    await page.evaluate(
      async (action) =>
        await (
          await fetch("/api/v1", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action }),
          })
        ).json(),
      action,
    );
  const result = await api("read");
  const guest = result.items.find((x) => x.kind === "Guest");
  const privateImage = url + "/api/v1/images?id=" + guest.id;
  const { readFileSync } = await import("node:fs");
  if (
    !(
      await page.request.put(privateImage, {
        headers: { Origin: url },
        data: readFileSync("public/pg192.png"),
      })
    ).ok()
  )
    throw Error("image failed");
  if (!(await page.request.get(privateImage)).ok())
    throw Error("image fetch failed");
  await click("PG360 Assistant");
  await click("Monthly report");
  await click("Confirm");
  await page
    .getByText(/Rent ₹/)
    .first()
    .waitFor();
  await click("Cancel");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/private/tmp/pg-desktop.png" });
  await click("Reports");
  await page.getByRole("button", { name: / profile$/i }).click();
  await click("Sign out");
  await page.getByLabel("Mobile number").fill("9000000002");
  await click("Get verification code");
  await page.getByLabel("Verification code").waitFor();
  await page
    .getByLabel("Verification code")
    .fill(
      (await page.locator("small").first().innerText()).match(/OTP (\d+)/)[1],
    );
  await click("Verify and sign in");
  await page.getByText("Set up your first property").waitFor();
  if ((await page.request.get(privateImage)).ok())
    throw Error("cross-tenant image");
  await page.getByRole("button", { name: / profile$/i }).click();
  await click("Sign out");
  await click("Open owner dashboard");
  await page.getByText("Rent collected this month").waitFor();
  await page.getByRole("button", { name: / profile$/i }).click();
  await click("Sign out");
  await click("Open admin dashboard");
  await page.getByText("Register business").waitFor();
  await page.getByRole("button", { name: / profile$/i }).click();
  await click("Sign out");
  console.log("Browser checks passed");
} finally {
  await browser?.close();
  dev.kill();
}
