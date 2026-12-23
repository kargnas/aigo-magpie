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

test("behind AIGO: stale or IP-changed saved egress proxies auto-retest once without touching fresh ones", async (t) => {
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: "reduce" })).newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const checkedAtIso = "2026-12-23T04:20:00Z";
  const checkedAtSec = Math.floor(Date.parse(checkedAtIso) / 1000);
  const testedIds = [];
  const cur = {
    theme: "light", lang: "ko", tray: "panel", currency: "usd", textSize: 100,
    proxy: "", proxyNow: "", proxySource: "off", pluginProxy: "",
    trayUsageEvery: 3, version: "test", dir: "/test", lanURLs: [],
    visionModels: [], imageGenModels: [], workbuddyCheckins: [],
    proxies: [
      { id: "px1", name: "aigo-1081 (egress-1081)", url: "socks5h://172.28.0.1:1081", check: { ok: true, ms: 6, ip: "168.107.7.77", loc: "KR", at: checkedAtSec + 10 } },
      { id: "px4", name: "aigo-1084 (egress-1084)", url: "socks5h://172.28.0.1:1084", check: { ok: true, ms: 5, ip: "152.67.207.71", loc: "KR", at: checkedAtSec - 3600 } },
    ],
    fx: { rate: 7.2, at: new Date().toISOString(), stale: false },
  };

  await page.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (data) => route.fulfill({ json: data });
    if (url.pathname === "/boot.js") return route.fulfill({ contentType: "text/javascript", body: `window.bootPrefs = ${JSON.stringify({ lang: "ko", theme: "light", web: true })};` });
    if (url.pathname === "/wails/runtime.js") return route.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    if (url.pathname === "/__aigo/egress-proxies") {
      return json({
        configured: true,
        checkedAt: checkedAtIso,
        proxies: [
          { port: 1081, tag: "egress-1081", socks5Url: "socks5h://172.28.0.1:1081", egressIp: "168.107.7.77", latencyMs: 6, healthy: true },
          { port: 1084, tag: "egress-1084", socks5Url: "socks5h://172.28.0.1:1084", egressIp: "146.56.110.111", latencyMs: 5, healthy: true },
        ],
      });
    }
    if (url.pathname === "/api/state") return json({ agents: [], profiles: [], settings: { lang: "ko", theme: "light" }, fx: cur.fx });
    if (url.pathname === "/api/settings") return json(cur);
    if (url.pathname === "/api/proxies/test") {
      const id = req.postDataJSON().id;
      testedIds.push(id);
      const out = { ok: true, ms: 7, ip: "146.56.110.111", loc: "KR", at: checkedAtSec + 20 };
      const target = cur.proxies.find((p) => p.id === id);
      if (target) target.check = out;
      return json(out);
    }
    if (url.pathname === "/api/plugins") return json({ plugins: [] });
    if (url.pathname === "/api/usage/quotas") return json([]);
    if (url.pathname === "/api/groups") return json({ groups: [], models: [] });
    if (url.pathname.startsWith("/api/")) return json({});
    const file = path.join(assets, url.pathname === "/" ? "index.html" : url.pathname);
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" }[path.extname(file)];
    return route.fulfill({ body: await fs.readFile(file), contentType });
  });

  await page.goto("http://magpie.test/?view=settings&tab=network");
  const rows = page.locator("#proxiesList .saved-proxy");
  await rows.nth(1).locator(".sub .proxy-ok", { hasText: "146.56.110.111" }).waitFor();
  assert.equal(await rows.nth(0).locator(".sub .proxy-ok").textContent(), "6ms · 168.107.7.77 · 대한민국");
  assert.equal(await rows.nth(1).locator(".sub .proxy-ok").textContent(), "7ms · 146.56.110.111 · 대한민국");
  assert.deepEqual(testedIds, ["px4"], "only the stale/mismatched AIGO egress proxy should be auto-retested once");
  assert.deepEqual(errors, []);
});
