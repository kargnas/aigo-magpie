// Run with Node's test runner and Playwright on the module path; see README.md.
// AIGO fork (AGENTS-fork.md P3): a saved proxy's Test says the address it
// left from, a check that got through is a green dot where the word was
// (the word stays in its title), a failed one keeps its words, and Korean
// calls the proxy's Saved mode 프리셋. ARTIFACT_DIR keeps a screenshot.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");
const { chromium } = require("playwright");

const assets = path.resolve(__dirname, "../assets");
function server(lang) {
  const cur = {
    theme: "light", lang, tray: "panel", currency: "usd", textSize: 100,
    proxy: "", proxyNow: "", proxySource: "off", pluginProxy: "",
    trayUsageEvery: 3, version: "test", dir: "/test", lanURLs: [],
    visionModels: [], imageGenModels: [], workbuddyCheckins: [],
    proxies: [
      { id: "px1", name: "Down", url: "http://10.0.0.1:8080" },
      { id: "px2", name: "Up", url: "socks5://192.168.1.2:1080" },
    ],
    fx: { rate: 7.2, at: new Date().toISOString(), stale: false },
  };
  return async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (data) => route.fulfill({ json: data });
    if (url.pathname === "/boot.js") return route.fulfill({ contentType: "text/javascript", body: `window.bootPrefs = ${JSON.stringify({ lang, theme: "light", web: true })};` });
    if (url.pathname === "/wails/runtime.js") return route.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    // magpie on its own, not behind AIGO: the egress picker stays away
    if (url.pathname.startsWith("/__aigo/")) return route.fulfill({ status: 404 });
    if (url.pathname === "/api/state") return json({ agents: [], profiles: [], settings: { lang, theme: "light" }, fx: cur.fx });
    if (url.pathname === "/api/settings") return json(cur);
    if (url.pathname === "/api/proxies/test") {
      return json(req.postDataJSON().id === "px2" ? { ok: true, ms: 42, ip: "203.0.113.9", loc: "JP", at: 1 } : { ok: false, error: "connect: connection refused", at: 1 });
    }
    if (url.pathname === "/api/plugins") return json({ plugins: [] });
    if (url.pathname === "/api/usage/quotas") return json([]);
    if (url.pathname === "/api/groups") return json({ groups: [], models: [] });
    if (url.pathname.startsWith("/api/")) return json({});
    const file = path.join(assets, url.pathname === "/" ? "index.html" : url.pathname);
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" }[path.extname(file)];
    return route.fulfill({ body: await fs.readFile(file), contentType });
  };
}

const labels = {
  en: { ok: "42 ms · 203.0.113.9 · Japan", said: "Reachable, 42 ms · 203.0.113.9 · Japan", down: "Unreachable: connect: connection refused", saved: "Saved" },
  ko: { ok: "42ms · 203.0.113.9 · 일본", said: "연결 가능, 42ms · 203.0.113.9 · 일본", down: "연결할 수 없음: connect: connection refused", saved: "프리셋" },
};

for (const lang of Object.keys(labels)) {
  const l = labels[lang];
  test(`${lang}: a saved proxy's check is a green dot, its exit address, and words only when it failed`, async (t) => {
    const browser = await chromium.launch({ channel: "chromium" });
    t.after(() => browser.close());
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: "reduce" })).newPage();
    page.setDefaultTimeout(4000);
    page.setDefaultNavigationTimeout(60000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", server(lang));
    await page.goto("http://magpie.test/?view=settings&tab=network");
    const rows = page.locator("#proxiesList .saved-proxy");
    await rows.nth(1).waitFor();

    await rows.nth(1).locator("button").first().click();
    const ok = rows.nth(1).locator(".sub .proxy-ok");
    await ok.waitFor();
    assert.equal(await ok.textContent(), l.ok);
    assert.equal(await ok.getAttribute("title"), l.said);
    const dot = await ok.evaluate((e) => {
      const s = getComputedStyle(e, "::before"), probe = document.createElement("i");
      probe.style.color = "var(--green)";
      e.append(probe);
      const green = getComputedStyle(probe).color;
      probe.remove();
      return { bg: s.backgroundColor, green, w: s.width, h: s.height, r: s.borderRadius };
    });
    assert.deepEqual([dot.bg, dot.w, dot.h, dot.r], [dot.green, "7px", "7px", "50%"]);
    // the line is read where it is, never held back for the pointer
    assert((await ok.boundingBox()).height >= 10);

    await rows.nth(0).locator("button").first().click();
    await rows.nth(0).getByText(l.down).waitFor();
    assert.equal(await rows.nth(0).locator(".proxy-ok").count(), 0);
    assert.equal(await ok.textContent(), l.ok, "the other row keeps what its check found");

    await page.locator("#proxySegs").getByRole("button", { name: l.saved, exact: true }).waitFor();
    if (process.env.ARTIFACT_DIR) await page.locator("#proxiesList").screenshot({ path: path.join(process.env.ARTIFACT_DIR, `aigo-proxy-check-${lang}.png`) });
    assert.deepEqual(errors, []);
  });
}

test("each network visit and retest waits for its own result, even when the IP looked current", async (t) => {
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  await page.clock.install();
  const { EventEmitter, once } = require("node:events");
  const tests = new EventEmitter();
  const pending = [];
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", server("en"));
  const url = "socks5h://172.28.0.1:1081";
  const old = { ok: true, ms: 6, ip: "198.51.100.10", at: Math.floor(Date.now() / 1000) };
  await page.route("**/api/settings", route => route.fulfill({ json: {
    lang: "en", theme: "light", proxy: "", pluginProxy: "", proxySource: "off", lanURLs: [],
    proxies: [{ id: "px1", name: "AIGO", url, check: old }],
  }}));
  await page.route("**/__aigo/**", route => route.fulfill({ json: {
    configured: true, host: "172.28.0.1", portStart: 1081, portEnd: 1090, checkedAt: new Date().toISOString(),
    proxies: [{ port: 1081, socks5Url: url, egressIp: old.ip, healthy: true }],
  }}));
  await page.route("**/api/proxies/test", route => { pending.push(route); tests.emit("ready"); });
  await page.goto("http://magpie.test/?view=settings&tab=network");
  const row = page.locator("#proxiesList .saved-proxy");
  const dot = row.locator(".proxy-ok");
  await row.waitFor();
  assert.doesNotMatch(await row.textContent(), /198[.]51[.]100/);
  async function nextTest() {
    await row.getByRole("button", { name: "Testing…" }).waitFor();
    if (!pending.length) await once(tests, "ready", { signal: AbortSignal.timeout(5000) });
    assert.equal(await dot.count(), 0);
    assert.equal(await row.locator(".err").count(), 0);
    const req = pending.shift();
    assert.deepEqual(req.request().postDataJSON(), { id: "px1" });
    return req;
  }
  const up = { ok: true, ms: 4, ip: "203.0.113.20" };
  await (await nextTest()).fulfill({ json: up });
  await dot.waitFor();
  assert.match(await dot.textContent(), /203[.]0[.]113[.]20/);
  await row.getByRole("button", { name: "Test", exact: true }).click();
  await (await nextTest()).fulfill({ json: { ok: false, error: "refused" } });
  await row.getByText("Unreachable: refused").waitFor();
  await row.getByRole("button", { name: "Test", exact: true }).click();
  const delayed = await nextTest();
  await page.locator(":is(#setTab-general, .nav-s[data-of=setTab-general]):visible").click();
  await page.locator(":is(#setTab-network, .nav-s[data-of=setTab-network]):visible").click();
  await (await nextTest()).fulfill({ json: up });
  await dot.waitFor();
  await delayed.fulfill({ json: { ok: false, error: "late" } });
  assert.match(await dot.textContent(), /203[.]0[.]113[.]20/);
  await row.getByRole("button", { name: "Test", exact: true }).click();
  await (await nextTest()).fulfill({ status: 503, json: { error: "offline" } });
  await row.getByText(/The test couldn't run/).waitFor();
  assert.doesNotMatch(await row.textContent(), /Unreachable|late|203[.]0[.]113/);
  await row.getByRole("button", { name: "Test", exact: true }).click();
  await (await nextTest()).fulfill({ json: { ok: true } });
  await row.getByText(/The test couldn't run: no answer/).waitFor();
  assert.equal(await dot.count(), 0);
  await page.clock.fastForward(30_001);
  await (await nextTest()).fulfill({ json: { ...up, ip: "203.0.113.30" } });
  await dot.waitFor();
  assert.match(await dot.textContent(), /203[.]0[.]113[.]30/);
  await page.locator(":is(#setTab-general, .nav-s[data-of=setTab-general]):visible").click();
  await page.clock.fastForward(60_001);
  assert.equal(pending.length, 0);
  assert.deepEqual(errors, []);
});

test("opening the AIGO picker waits for a new scan on every click", async (t) => {
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", server("en"));
  let count = 0;
  await page.route("**/__aigo/**", route => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: { configured: true } });
    assert.ok(req.url().endsWith("/egress-proxies/scan"));
    count++;
    return route.fulfill({ json: { configured: true, host: "172.28.0.1", portStart: 1081, portEnd: 1081,
      proxies: [{ port: 1081, socks5Url: "socks5h://172.28.0.1:1081", healthy: true, egressIp: "203.0.113." + count }] } });
  });
  await page.goto("http://magpie.test/?view=settings&tab=network");
  await page.locator("#proxiesList .aigo-proxy-import").waitFor();
  await page.getByRole("button", { name: "Add proxy", exact: true }).click();
  const pick = page.locator(".proxy-form .aigo-proxy-pick");
  await pick.waitFor();
  for (let i = 0; i < 2; i++) {
    const expected = count + 1;
    await pick.click();
    const menu = page.locator(".proto-menu");
    await menu.getByText("203.0.113." + expected).waitFor();
    assert.equal(count, expected);
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "detached" });
  }
  assert.deepEqual(errors, []);
});
