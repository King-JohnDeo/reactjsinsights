import { randomBytes, createHmac } from "node:crypto";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync, mkdtempSync, cpSync, symlinkSync } from "node:fs";
const secret = randomBytes(32).toString("hex");
const url = "http://127.0.0.1:3497";
if (
  await fetch(url)
    .then(() => true)
    .catch(() => false)
)
  throw Error("Test port in use");
const dir = mkdtempSync(join(tmpdir(), "pg-upi-"));
for (const f of [
  "app",
  "public",
  "server",
  "next.config.ts",
  "tsconfig.json",
  "package.json",
])
  cpSync(f, dir + "/" + f, { recursive: true });
symlinkSync(process.cwd() + "/node_modules", dir + "/node_modules");
const dev = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    "3497",
  ],
  {
    cwd: dir,
    env: {
      ...process.env,
      PG_ORIGIN: url,
      PG_MOCK_WEBHOOK_SECRET: secret,
      PG_DEMO: "1",
      PG_BROWSER_DB: "1",
    },
    stdio: "ignore",
  },
);
let b;
try {
  b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: 320, height: 850 } });
  p.setDefaultTimeout(12000);
  for (let i = 0; i < 40; i++) {
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((r) => setTimeout(r, 400));
  }
  await fetch(url + "/pay");
  await fetch(url + "/api/v1/pay");
  await fetch(url + "/api/v1");
  const webhook = async (body, signature) =>
    fetch(url + "/api/v1/pay/webhook", {
      method: "POST",
      body,
      headers: { "x-pg-signature": signature },
    });
  if ((await webhook("{}", "invalid")).status !== 400)
    throw Error("Expected signature rejection");
  await p.goto(url);
  await p.getByText("Open owner dashboard").click();
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Payments");
  const d = p.locator("dialog.upi-sheet");
  await click("UPI requests");
  await d.locator(".upi-picker > button").click();
  const choices = d.locator(".upi-choices button");
  const expected = await p
    .getByRole("button", {
      name: "Request UPI",
      exact: true,
      includeHidden: true,
    })
    .count();
  if (!expected || (await choices.count()) !== expected)
    throw Error("Outstanding invoice count mismatch");
  if (
    await choices.evaluateAll((nodes) =>
      nodes.some(
        (node) =>
          Number(
            node.querySelector(".upi-due").textContent.replace(/[^0-9.]/g, ""),
          ) <= 0,
      ),
    )
  )
    throw Error("Paid invoice in request picker");
  const search = d.getByLabel("Search outstanding invoices");
  await search.fill("no-such-guest");
  await d.getByText("No matching invoices").waitFor();
  await search.fill("");
  await search.press("ArrowDown");
  await p.keyboard.press("Enter");
  await d.locator(".upi-menu").waitFor({ state: "hidden" });
  await click("Close requests");
  await click("Request UPI");
  await d.waitFor();
  await d.locator("summary").click();
  await click("Create invoice link");
  const permanent = await d.locator("details a").first().getAttribute("href");
  await d.getByLabel("Amount (₹)").fill("50");
  await click("Create UPI request");
  await click("Hide sharing");
  await click("Share / resend");
  const pay = await d.locator("article a").first().getAttribute("href");
  if (await d.evaluate((el) => el.scrollWidth > el.clientWidth + 1))
    throw Error("overflow");

  const guest = await b.newPage({ viewport: { width: 320, height: 800 } });
  guest.setDefaultTimeout(10000);
  await guest.goto(permanent);
  const due = await guest.locator(".upi-summary strong").innerText();
  await guest.goto(pay);
  await guest.getByText("Start mock UPI payment").waitFor();
  const race = await guest.evaluate(async () =>
    Promise.all(
      ["begin", "begin"].map(
        async (action) =>
          (
            await fetch("/api/v1/pay", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ key: location.hash.slice(1), action }),
            })
          ).status,
      ),
    ),
  );
  if (race.sort().join() !== "200,404") throw Error("race " + race);
  const event = await p.evaluate(async () => {
    const response = await fetch("/api/v1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read" }),
    });
    const r = (await response.json()).items.find(
      (i) => i.kind === "PaymentRequest" && i.status === "Processing",
    );
    return JSON.stringify({
      org: r.org,
      merchant: r.merchant,
      invoice: r.invoice,
      attempt: r.attempt,
      request: r.id,
      reference: "mock_" + r.attempt,
      paise: r.amount,
      currency: "INR",
      status: "captured",
      time: Date.now(),
    });
  });
  const signature = createHmac("sha256", secret).update(event).digest("hex");
  if ((await webhook(event + " ", signature)).status !== 400)
    throw Error("Modified event accepted");
  await guest.reload();
  await guest.getByText("Simulate success").click();
  await guest.getByText("Print / save PDF").waitFor();
  if (await guest.getByText("Start mock UPI payment").count())
    throw Error("link still active");
  if ((await webhook(event, signature)).status !== 204)
    throw Error("Replay not acknowledged");
  await guest.goto(permanent);
  await guest.getByText("Invoice · Outstanding").waitFor();
  const after = await guest.locator(".upi-summary strong").innerText();
  if (
    Number(due.replace(/[^0-9.]/g, "")) -
      Number(after.replace(/[^0-9.]/g, "")) !==
    50
  )
    throw Error("stale invoice");
  await p.bringToFront();
  await d.getByText("Download receipt").waitFor({ timeout: 18000 });
  await click("Close requests");
  await click("Rooms");
  await click("UPI requests");
  await d.waitFor();
  await click("Close requests");
  await p.locator(".beds .Occupied").first().click();
  await click("Invoices & UPI history");
  await d.waitFor();
  console.log("Mock payment browser checks passed");
} finally {
  await b?.close();
  dev.kill();
  await new Promise((resolve) =>
    dev.exitCode !== null ? resolve() : dev.once("exit", resolve),
  );
  rmSync(dir, { recursive: true, force: true });
}
