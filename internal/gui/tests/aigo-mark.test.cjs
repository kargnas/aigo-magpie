// Run with Node's test runner and Playwright on the module path; see README.md.
// AIGO fork (AGENTS-fork.md, "The AIGO Mark"): each thing this fork adds for
// AIGO has the AIGO logo beside it, and the logo pointed at or focused says why
// the thing is there, what its logic does and what magpie does without it.
// ARTIFACT_DIR keeps screenshots.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");
const { fixture } = require("./fixtures/caller-keys.cjs");

const LEAD = { en: ["Added for AIGO", "Why: ", "What it does: ", "Without it: "], ko: ["AIGO를 위해 추가한 기능", "이유: ", "하는 일: ", "이 기능이 없으면: "] };
const issued = { id: "issued-1", name: "aigo:member-1@example.test:0123456789ab", masked: "sk-magpie-key-…000001", issuer: "issuer" };
const keys = [{ id: "issuer", name: "Issuer", masked: "…0001", issues: true }, issued, { id: "laptop", name: "Laptop", masked: "…0002" }];
const settings = (lang) => ({
  theme: "light", lang, tray: "panel", currency: "usd", textSize: 100, proxy: "", proxyNow: "", proxySource: "off", pluginProxy: "",
  trayUsageEvery: 3, version: "test", dir: "/test", lanURLs: [], visionModels: [], imageGenModels: [], workbuddyCheckins: [],
  proxies: [{ id: "px1", name: "Office", url: "http://10.0.0.1:8080" }], fx: { rate: 7.2, at: new Date().toISOString(), stale: false },
});

async function open(t, engine, lang, view, { behindAIGO = true, height = 900 } = {}) {
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ channel: "chromium" }));
  t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1100, height }, reducedMotion: "reduce" })).newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route("**/*", fixture(lang, "light", [], { lan: true, keys }));
  await page.route("**/api/settings", (r) => r.fulfill({ json: settings(lang) }));
  if (behindAIGO) await page.route("**/__aigo/**", (r) => r.fulfill({ json: {
    configured: true, host: "172.28.0.1", portStart: 1081, portEnd: 1081,
    proxies: [{ port: 1081, socks5Url: "socks5h://172.28.0.1:1081", healthy: true, egressIp: "203.0.113.9" }],
  } }));
  await page.goto("http://magpie.test/?view=" + view);
  return page;
}

// the logo is drawn, and says the same words pointed at, focused and to a
// screen reader; away from it they go
async function says(page, mark, lang, shot) {
  await mark.waitFor();
  assert.ok(await mark.locator("img").evaluate((i) => i.decode().then(() => i.naturalWidth > 0)), "the logo is drawn");
  const tip = page.locator('.aigo-tip[role="tooltip"]');
  assert.equal(await tip.count(), 0);
  await mark.hover();
  await tip.waitFor();
  const lines = await tip.locator("p").allTextContents();
  assert.equal(lines.length, 4);
  LEAD[lang].forEach((lead, i) => assert.ok(lines[i].startsWith(lead), `${lines[i]} starts with ${lead}`));
  assert.ok(lines[1].length > 60 && lines[2].length > 60, "a reason and the logic, not a label");
  assert.equal(await mark.getAttribute("aria-label"), lines.join("\n"));
  const b = await tip.boundingBox(), v = page.viewportSize();
  assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height, "the words are inside the window");
  if (process.env.ARTIFACT_DIR) await page.screenshot({ path: path.join(process.env.ARTIFACT_DIR, `aigo-mark-${shot}-${lang}.png`) });
  await page.mouse.move(1, 899);
  await tip.waitFor({ state: "detached" });
  await mark.focus();
  await tip.waitFor();
  await page.keyboard.press("Escape");
  await tip.waitFor({ state: "detached" });
  return lines;
}

for (const engine of (process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "webkit"])) {
  for (const lang of ["en", "ko"]) {
    test(`${engine} ${lang}: the proxies' heading and the picker of a proxy field say why AIGO is there`, async (t) => {
      const page = await open(t, engine, lang, "settings&tab=network");
      const head = page.locator("#proxiesList").locator("xpath=preceding-sibling::*[1]").locator(".aigo-mark");
      const heading = await says(page, head, lang, engine + "-proxies");
      await page.locator("#proxiesList .proxy-add button").first().click();
      await page.locator(".proxy-form .aigo-proxy-pick").waitFor();
      const picker = await says(page, page.locator(".proxy-form .aigo-mark"), lang, engine + "-picker");
      assert.notEqual(picker[2], heading[2]);
      assert.equal(await head.count(), 1, "drawn again, the heading still has one logo");
    });

    test(`${engine} ${lang}: the map of the issued keys says why the keys are held and drawn so`, async (t) => {
      const page = await open(t, engine, lang, "gateway");
      const mark = page.locator("#gatewayKeys .gw-issued .aigo-mark");
      const lines = await says(page, mark, lang, engine + "-keys");
      assert.match(lines[2], /\*\/-/);
      await page.evaluate(() => loadGatewayKeys());
      await page.evaluate(() => renderGatewayKeys());
      assert.equal(await mark.count(), 1, "a redraw leaves one logo");
    });
  }

  test(`${engine}: a logo taken away under the pointer takes its words along`, async (t) => {
    const page = await open(t, engine, "en", "settings&tab=network");
    await page.locator("#proxiesList .proxy-add button").first().click();
    const mark = page.locator(".proxy-form .aigo-mark");
    await mark.hover();
    await page.locator(".aigo-tip").waitFor();
    await mark.evaluate((m) => m.remove());
    await page.mouse.move(2, 2);
    await page.locator(".aigo-tip").waitFor({ state: "detached" });
  });

  test(`${engine}: a key that reaches a logo out of sight shows its words, and they stay as it scrolls in`, async (t) => {
    const page = await open(t, engine, "en", "settings&tab=network", { height: 260 });
    const mark = page.locator("#setPage-network .row-head .aigo-mark");
    await mark.waitFor();
    assert.ok((await mark.boundingBox()).y > 260, "the logo starts below the window");
    await mark.evaluate((m) => m.focus());
    await page.waitForFunction(() => document.activeElement.getBoundingClientRect().bottom <= innerHeight);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const [tip, b] = [await page.locator(".aigo-tip").boundingBox(), await mark.boundingBox()];
    assert.ok(tip && tip.x <= b.x + b.width && tip.x + tip.width >= b.x, "the words are at the logo");
  });

  test(`${engine}: a click on the logo keeps an address typed beside it, saved as the row is left`, async (t) => {
    const page = await open(t, engine, "en", "settings&tab=network");
    const saved = [];
    page.on("request", (r) => r.method() === "POST" && r.url().endsWith("/api/settings") && saved.push(r.postDataJSON()));
    const row = page.locator("#proxySegs");
    await row.getByRole("button", { name: "Custom", exact: true }).click();
    const field = row.locator("input.proxy").first();
    await field.fill("http://10.9.8.7:8080");
    await row.locator(".aigo-mark").click();
    assert.ok(await field.evaluate((i) => i === document.activeElement), "the field keeps the focus");
    await page.mouse.click(700, 880);
    await page.waitForFunction(() => document.activeElement?.tagName !== "INPUT");
    for (let i = 0; i < 50 && !saved.length; i++) await page.waitForTimeout(50);
    assert.equal(saved.length, 1);
    assert.match(JSON.stringify(saved[0]), /10\.9\.8\.7:8080/);
  });

  test(`${engine}: magpie on its own has no picker and no logo at a proxy field`, async (t) => {
    const page = await open(t, engine, "en", "settings&tab=network", { behindAIGO: false });
    // the page's own question first, so the next answer is the form's
    await page.waitForLoadState("networkidle");
    const asked = page.waitForResponse((r) => r.url().includes("/__aigo/"));
    await page.locator("#proxiesList .proxy-add button").first().click();
    await (await asked).finished();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await page.locator(".proxy-form .aigo-mark, .proxy-form .aigo-proxy-pick").count(), 0);
  });
}
