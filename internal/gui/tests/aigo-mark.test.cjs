// Run with Node's test runner and Playwright on the module path; see README.md.
// AIGO fork (AGENTS-fork.md P8): the AIGO logo stands once beside Spend extra
// usage, takes the keyboard's focus, and says in every language why a Claude
// account has no fast mode here. ARTIFACT_DIR keeps a screenshot.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");
const { provPrefsProviders, openProvPrefs, inEditor } = require("./reader.cjs");

const assets = path.resolve(__dirname, "../assets");
const words = {
  en: "answered at the usual speed", zh: "标准速度回答", "zh-TW": "標準速度回答",
  ja: "標準の速度で答えます", de: "in normaler Geschwindigkeit", ko: "보통 속도로 답해요",
};

function serve(lang) {
  const settings = { lang, theme: "light" };
  return async (r) => {
    const url = new URL(r.request().url());
    const json = (data) => r.fulfill({ json: data });
    if (url.pathname === "/boot.js") return r.fulfill({ contentType: "text/javascript", body: `window.bootPrefs = {lang:"${lang}",theme:"light",web:true};` });
    if (url.pathname === "/wails/runtime.js") return r.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    if (url.pathname === "/api/state") return json({ agents: [], profiles: [], settings });
    if (url.pathname === "/api/settings") {
      if (r.request().method() === "POST") Object.assign(settings, JSON.parse(r.request().postData()));
      return json(settings);
    }
    if (url.pathname === "/api/groups") return json({ models: [], groups: [], pools: [] });
    if (url.pathname === "/api/providers") return json(provPrefsProviders(["claude"], { claude: "Claude Code" }));
    if (url.pathname.startsWith("/api/")) return json({});
    if (url.pathname.startsWith("/__aigo/")) return r.fulfill({ status: 404 });
    const file = path.join(assets, url.pathname === "/" ? "index.html" : url.pathname);
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" }[path.extname(file)];
    await r.fulfill({ body: await fs.readFile(file), contentType });
  };
}

for (const engine of (process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "webkit"])) {
  for (const lang of Object.keys(words)) for (const width of [1100, 420]) {
    test(`${engine} ${lang} ${width}: the AIGO logo says why there is no fast mode`, async (t) => {
      const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ channel: "chromium" }));
      t.after(() => browser.close());
      const page = await (await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 })).newPage();
      page.setDefaultTimeout(5000);
      page.setDefaultNavigationTimeout(60000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", serve(lang));
      await openProvPrefs(page, "claude");
      const row = page.locator(".editor #claudeRunList > #claudeExtraRow"), mark = row.locator(".name .aigo-mark");
      await inEditor(page, row);
      const check = async () => {
        await mark.waitFor();
        assert.equal(await page.locator(".aigo-mark").count(), 1);
        const said = await mark.getAttribute("title");
        assert(said.includes("AIGO") && said.includes(words[lang]), said);
        assert.equal(await mark.getAttribute("aria-label"), said);
      };
      await check();
      const at = await mark.evaluate((e) => {
        const r = e.getBoundingClientRect(), n = e.parentElement.getBoundingClientRect();
        return { w: r.width, h: r.height, off: Math.abs((r.top + r.bottom) / 2 - (n.top + n.bottom) / 2), in: r.right <= innerWidth };
      });
      assert(at.w === 14 && at.h === 14 && at.off <= 2 && at.in, JSON.stringify(at));
      await mark.focus();
      assert(await mark.evaluate((e) => document.activeElement === e));
      if (process.env.ARTIFACT_DIR) await row.screenshot({ path: path.join(process.env.ARTIFACT_DIR, `aigo-mark-${engine}-${lang}-${width}.png`) });
      const post = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/api/settings"));
      await row.locator(".segs button").first().click();
      await post;
      await page.locator('#claudeExtraRow .segs button[aria-pressed="true"]').first().waitFor();
      await check();
      assert.deepEqual(errors, []);
    });
  }
}
