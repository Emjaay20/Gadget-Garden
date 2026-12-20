// Run locally against CatalogueSeeder; --live only reads publicly available pages.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const [mode, count] = process.argv.slice(2);
const live = mode === "--live";
const origin = live ? "https://gadgetsgarden.aetherhost.app" : "http://127.0.0.1:3109";
assert([undefined, "--live", "--burst"].includes(mode));

async function page(path, ...markers) {
  const response = await fetch(origin + path, {
    headers: { "user-agent": "WhatsApp/2.0" },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, 200, path + " status " + response.status);
  const html = await response.text();
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  for (const marker of markers) {
    assert(markup.includes(marker), path + " missing " + marker);
  }
  return markup;
}

const grids = [
  // Home only shows four laptops. Check a featured fixture, not a product
  // whose position depends on the timestamps of the seeding run.
  ["/", 'href="/product/alienware-x15-r1"'],
  ["/shop", 'href="/product/hp-elitebook-840-g8"'],
  ["/shop?category=laptops", 'href="/product/dell-latitude-7420"'],
  ["/shop?category=gaming", 'href="/product/alienware-x15-r1"'],
];

if (mode === "--burst") {
  // Never use a configurable URL for stress checks. Only loopback, no redirects.
  assert(["100", "500", "1000"].includes(count), "choose 100, 500 or 1000 requests");
  const elapsed = [];
  const results = await Promise.allSettled(Array.from({ length: Number(count) }, async (_, i) => {
    const start = performance.now();
    await page(...grids[i % grids.length]);
    elapsed.push(Math.round(performance.now() - start));
  }));
  elapsed.sort((a, b) => a - b);
  const errors = results.filter((r) => r.status === "rejected");
  console.log({ requests: results.length, failures: errors.length, p95ms: elapsed[Math.ceil(elapsed.length * 0.95) - 1] });
  if (errors.length) throw errors[0].reason;
} else if (live) {
  await page("/health", "OK");
  await page("/shop", "Compare condition");
  await page("/admin/login", "Sign in to manage orders");
  console.log("Live readiness, catalogue and staff login OK");
} else {
  for (const grid of grids) await page(...grid);
  const budget = await page("/shop?category=laptops&max_price=700000", "hp-elitebook-840-g8");
  assert(!budget.includes('href="/product/alienware-x15-r1"'));
  const unit = "/product/hp-elitebook-840-g8?unit=GG-EB840-001";
  await page(unit, 'property="og:title" content="HP EliteBook 840 G8 — ₦620,000', unit + '"');
  await page("/buying", "Lagos (Mainland)", "₦3,500", "Online instalments are currently unavailable");
  await page("/account/login", 'href="/account/recover"');
  await page("/account/recover", "Email me a reset link");
  await page("/checkout", "Order with the store", "No order or reservation has been made");
  console.log("Local catalogue, unit link, delivery, recovery and paused checkout OK");
}
