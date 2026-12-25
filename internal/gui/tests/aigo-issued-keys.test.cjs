// Run with Node's test runner and Playwright on the module path; see README.md.
// AIGO fork (AGENTS-fork.md P5): the keys issued under a key are one folded
// line for it below the keys the user made, however many they are. Opened,
// they are listed by name with a search, which a redraw keeps as it was; the
// fold stays open over a reload; the user's own keys still move to the place
// they are dropped at though the issued ones among them are out of sight; and
// Connect offers no issued key. ARTIFACT_DIR keeps a screenshot.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");
const { fixture } = require("./fixtures/caller-keys.cjs");

const MEMBERS = 120;
const words = {
  en: (n) => `Keys issued by Issuer · ${n}`,
  ko: (n) => `Issuer 키로 발급한 키 · ${n}개`,
};
const email = (n) => `member-${n}@example.test`;
const issued = (n) => ({ id: "issued-" + n, name: `aigo:${email(n)}:0123456789ab`, masked: "sk-magpie-key-…" + String(n).padStart(6, "0"), issuer: "issuer", expires: new Date(Date.now() + 864e5).toISOString() });
// the order the store has: issued keys between the user's own
const listed = (members) => [
  { id: "issuer", name: "Issuer", masked: "…0001", issues: true },
  ...Array.from({ length: members }, (_, i) => issued(members - i)),
  { id: "laptop", name: "Laptop", masked: "…0002" },
  { id: "work", name: "Work", masked: "…0003" },
];

async function open(t, engine, lang, width, options) {
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ channel: "chromium" }));
  t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" })).newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [], events = [];
  page.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route("**/*", fixture(lang, "light", events, { lan: true, ...options }));
  await page.addInitScript(() => { try { localStorage.setItem("magpie.gwConnectFolded", "0"); } catch {} });
  await page.goto("http://magpie.test/?view=gateway");
  await page.locator('#gatewayKeys .acc[data-key="work"]').waitFor();
  const seen = (sel) => page.locator(sel + " .acc[data-key]").evaluateAll((rs) => rs.filter((r) => r.offsetParent).map((r) => r.dataset.key));
  return { page, events, own: () => seen("#gatewayKeys > .gw-keys"), under: () => seen("#gatewayKeys > .gw-issued") };
}

for (const engine of (process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "webkit"])) {
  for (const [lang, width] of [["en", 1100], ["ko", 1100], ["en", 420]]) {
    test(`${engine} ${lang} ${width}px: ${MEMBERS} issued keys are one line until opened, then a list with a search`, async (t) => {
      const { page, events, own, under } = await open(t, engine, lang, width, { keys: listed(MEMBERS) });
      const summary = page.locator("#gatewayKeys .gw-issued > summary"), find = page.locator('#gatewayKeys .gw-issued input[type="search"]');
      assert.deepEqual(await own(), ["issuer", "laptop", "work"]);
      assert.equal(await page.locator('#gatewayKeys .acc[data-key^="issued-"]').count(), 0, "folded, no issued key is drawn");
      assert.equal(await summary.textContent(), words[lang](MEMBERS));

      await summary.focus();
      await page.keyboard.press("Enter");
      await find.waitFor();
      assert.deepEqual(await under(), Array.from({ length: MEMBERS }, (_, i) => "issued-" + (i + 1)), "by name, 2 before 10");
      assert.deepEqual(await own(), ["issuer", "laptop", "work"]);
      assert(await summary.evaluate((s) => s === document.activeElement), "the keyboard stays on the fold");
      assert(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), "nothing wider than the window");
      if (process.env.ARTIFACT_DIR) await page.screenshot({ path: path.join(process.env.ARTIFACT_DIR, `${engine}-${lang}-${width}-issued-open.png`) });

      await find.fill("MEMBER-77@");
      assert.deepEqual(await under(), ["issued-77"]);
      await page.evaluate(() => loadGatewayKeys());
      await page.waitForFunction(() => document.activeElement?.type === "search" && document.activeElement.isConnected);
      assert.equal(await find.inputValue(), "MEMBER-77@", "a redraw keeps what was typed");
      assert.deepEqual(await under(), ["issued-77"]);
      await page.keyboard.type("example");
      assert.equal(await find.inputValue(), "MEMBER-77@example", "and the place it was typed at");
      await page.locator('#gatewayKeys .acc[data-key="issued-77"] .tick').click();
      await page.waitForFunction(() => document.querySelector('#gatewayKeys .acc[data-key="issued-77"]')?.classList.contains("off"));
      assert.deepEqual(events.filter((e) => e.action === "off-key"), [{ action: "off-key", body: { key: "issued-77" } }]);
      assert.deepEqual(await under(), ["issued-77"]);
      await find.fill("nobody");
      assert.deepEqual(await under(), []);
      assert(await page.locator("#gatewayKeys .gw-issued .none").isVisible(), "a search that finds none says so");

      await page.reload();
      await find.waitFor();
      assert.equal((await under()).length, MEMBERS, "open over a reload, its search empty");
      await summary.click();
      await find.waitFor({ state: "detached" });
      await page.reload();
      await page.locator('#gatewayKeys .acc[data-key="work"]').waitFor();
      assert.deepEqual(await under(), []);
    });
  }

  test(`${engine}: a redraw waits for a syllable being composed in the search`, async (t) => {
    const { page } = await open(t, engine, "ko", 1100, { keys: listed(MEMBERS) });
    await page.locator("#gatewayKeys .gw-issued > summary").click();
    const find = page.locator('#gatewayKeys .gw-issued input[type="search"]');
    await find.focus();
    const list = await page.locator("#gatewayKeys .gw-issued .gw-keys").elementHandle();
    await find.dispatchEvent("compositionstart");
    await page.evaluate(() => loadGatewayKeys());
    assert(await list.evaluate((l) => l.isConnected), "the list under the search is left alone");
    await find.dispatchEvent("compositionend");
    assert(!await list.evaluate((l) => l.isConnected), "and drawn again once it is typed");
  });

  test(`${engine}: a key of the user's own lands where it is moved, past the issued keys out of sight`, async (t) => {
    const { page, events, own } = await open(t, engine, "en", 1100, { keys: listed(3) });
    await page.locator('#gatewayKeys .acc[data-key="laptop"]').focus();
    await page.keyboard.press("Alt+ArrowUp");
    await page.waitForFunction(() => document.querySelector("#gatewayKeys .acc[data-key]").dataset.key === "laptop");
    await page.waitForFunction(() => document.querySelector("#status")?.classList.contains("ok"));
    await page.keyboard.press("Alt+ArrowDown");
    await page.waitForFunction(() => document.querySelector("#gatewayKeys .acc[data-key]").dataset.key === "issuer");
    assert.deepEqual(await own(), ["issuer", "laptop", "work"]);
    const moves = events.filter((e) => e.action === "move-key").map((e) => e.body);
    assert.deepEqual(moves, [{ key: "laptop", index: 0 }, { key: "laptop", index: 1 }]);
    await page.waitForFunction(() => document.querySelector("#status")?.classList.contains("ok"));
    await page.locator('#gatewayKeys .acc[data-key="work"]').focus();
    await page.keyboard.press("Alt+ArrowUp");
    await page.waitForFunction(() => [...document.querySelectorAll("#gatewayKeys > .gw-keys .acc")].map((r) => r.dataset.key).join() === "issuer,work,laptop");
    assert.deepEqual(events.filter((e) => e.action === "move-key").at(-1).body, { key: "work", index: 1 });
  });

  test(`${engine}: a few issued keys need no search, and Connect offers none of them`, async (t) => {
    const { page, under } = await open(t, engine, "en", 1100, { keys: listed(3) });
    await page.locator("#gatewayKeys .gw-issued > summary").click();
    await page.locator('#gatewayKeys .acc[data-key="issued-1"]').waitFor();
    assert.equal((await under()).length, 3);
    assert.equal(await page.locator('#gatewayKeys input[type="search"]').count(), 0);
    await page.locator("#connectKey").click();
    const offered = await page.locator(".proto-menu .pm-name").allTextContents();
    assert(offered.includes("Laptop"), offered.join());
    assert(!offered.some((n) => n.startsWith("aigo:")), offered.join());
  });
}
