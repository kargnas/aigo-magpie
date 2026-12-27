// Run with Node's test runner and Playwright on the module path; see README.md.
// AIGO fork (AGENTS-fork.md P5): the keys issued under a key are a map below
// the keys the user made, a square for each, the last used first. A square
// picked, by a click, the arrows or the search, is named in the line under
// the map; a redraw leaves the search and the squares where they are; the
// user's own keys still move to the place they are dropped at though the
// issued ones among them aren't in the list; and Connect offers no issued
// key. ARTIFACT_DIR keeps a screenshot.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");
const { fixture } = require("./fixtures/caller-keys.cjs");

const MEMBERS = 120;
const words = {
  en: { head: (n) => `Keys issued by Issuer · ${n}`, hint: "Pick a square to see whose key it is", none: "No matches.", used: "Used 2 hours ago · Today $1.42 · until ", old: "Not used yet", off: "Can't be used", now: "Used in the last hour" },
  ko: { head: (n) => `Issuer 키로 발급한 키 · ${n}개`, hint: "칸을 누르면 누구의 키인지 볼 수 있어요", none: "일치하는 항목이 없어요.", used: "2시간 전 사용 · 오늘 $1.42 · ", old: "아직 사용 안 함", off: "쓸 수 없음", now: "1시간 안에 사용" },
};
const email = (n) => `member-${n}@example.test`;
const before = (hours) => new Date(Date.now() - hours * 36e5).toISOString();
const spend = (last) => {
  const x = { calls: last ? 3 : 0, tokens: last ? 1200 : 0, cost: last ? 1.42 : 0 };
  return { today: x, month: x, total: x, ...(last ? { last } : {}) };
};
// member n used its key n hours ago, and the last ten haven't yet
const issued = (n) => ({ id: "issued-" + n, name: `aigo:${email(n)}:0123456789ab`, masked: "sk-magpie-key-…" + String(n).padStart(6, "0"), issuer: "issuer", expires: before(-9), spend: spend(n <= MEMBERS - 10 ? before(n) : "") });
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
  const map = page.locator("#gatewayKeys > .gw-issued");
  return {
    page, events, map,
    find: map.locator('input[type="search"]'),
    line: map.locator(".accts > .acc"),
    square: (n) => map.locator(`.gw-sq[data-key="issued-${n}"]`),
    own: () => page.locator("#gatewayKeys > .gw-keys .acc[data-key]").evaluateAll((rs) => rs.map((r) => r.dataset.key)),
    squares: (sel = "") => map.locator(".gw-map > .gw-sq" + sel).evaluateAll((bs) => bs.map((b) => +b.dataset.key.replace("issued-", ""))),
    picked: () => map.locator('.gw-sq[aria-selected="true"]').evaluateAll((bs) => bs.map((b) => +b.dataset.key.replace("issued-", ""))),
  };
}

const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

for (const engine of (process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "webkit"])) {
  for (const [lang, width] of [["en", 1100], ["ko", 1100], ["en", 420]]) {
    test(`${engine} ${lang} ${width}px: ${MEMBERS} issued keys are a map, and the one picked or searched for is named`, async (t) => {
      const w = words[lang];
      const { page, map, find, line, square, own, squares, picked } = await open(t, engine, lang, width, { keys: listed(MEMBERS) });
      assert.deepEqual(await own(), ["issuer", "laptop", "work"]);
      assert.equal(await map.locator(".row-head .label").textContent(), w.head(MEMBERS));
      assert.deepEqual((await squares()).slice(0, MEMBERS - 10), upTo(MEMBERS - 10), "the last used first");
      assert.deepEqual([(await squares(".now")).length, (await squares(".half")).length, (await squares(".old")).length], [0, 11, MEMBERS - 11]);
      assert.equal(await line.textContent(), w.hint);

      await square(2).click();
      assert.deepEqual(await picked(), [2]);
      const said = await line.textContent();
      assert(said.startsWith(email(2) + w.used), said);
      assert(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), "nothing wider than the window");
      if (process.env.ARTIFACT_DIR) await map.evaluate((m) => m.scrollIntoView({ block: "center" })), await page.screenshot({ path: path.join(process.env.ARTIFACT_DIR, `${engine}-${lang}-${width}-issued-map.png`) });

      await find.fill("MEMBER-7");
      assert.deepEqual(await picked(), [7]);
      assert.deepEqual(await squares(":not(.dim)"), [7, ...upTo(10).map((n) => 69 + n)]);
      await find.fill("member-115@");
      assert.deepEqual(await picked(), [115]);
      assert((await line.textContent()).startsWith(email(115) + w.old));
      await find.fill("nobody");
      assert.deepEqual(await picked(), []);
      assert.equal(await line.textContent(), w.none);
      await square(3).click();
      assert.equal(await find.inputValue(), "", "a square outside the search ends it");
      assert.deepEqual([await picked(), (await squares(".dim")).length], [[3], 0]);
    });
  }

  test(`${engine}: a redraw leaves the search, a syllable being composed and the squares where they are`, async (t) => {
    const keys = listed(MEMBERS);
    const { page, find, square, squares, picked } = await open(t, engine, "ko", 1100, { keys });
    await find.fill("member-77@");
    await find.evaluate((f) => f.setSelectionRange(3, 3));
    await find.dispatchEvent("compositionstart");
    Object.assign(keys.find((k) => k.id === "issued-77"), { spend: spend(before(0)) });
    await page.evaluate(() => refreshGatewayKeys());
    await page.waitForFunction(() => document.querySelector('.gw-sq[data-key="issued-77"]').classList.contains("now"));
    assert(await find.evaluate((f) => f === document.activeElement && f.selectionStart === 3 && f.value === "member-77@"));
    assert.deepEqual([(await squares()).indexOf(77), await picked()], [76, [77]], "used just now, and in its place");
    assert.equal(await square(77).getAttribute("title"), `${email(77)} · ${words.ko.now}`);

    keys.splice(keys.findIndex((k) => k.id === "issued-5"), 1, { ...issued(5), id: "issued-500", spend: spend("") });
    await page.evaluate(() => refreshGatewayKeys());
    await square(500).waitFor();
    assert.equal((await squares()).at(-1), 500, "a new key's square comes last");
    assert.equal(await square(5).count(), 0);
    await page.evaluate(() => loadGatewayKeys());
    await page.waitForFunction(() => document.querySelector(".gw-map > .gw-sq").dataset.key === "issued-77");

    keys.splice(0, keys.length, ...keys.filter((k) => !k.issuer));
    await page.evaluate(() => refreshGatewayKeys());
    await page.locator("#gatewayKeys > .gw-issued").waitFor({ state: "detached" });
  });

  test(`${engine}: the map is one tab stop, and the arrows walk its squares`, async (t) => {
    const { page, find, picked } = await open(t, engine, "en", 1100, { keys: listed(MEMBERS) });
    assert.equal(await page.locator('.gw-map > .gw-sq[tabindex="0"]').count(), 1);
    await page.locator('.gw-map > .gw-sq[tabindex="0"]').focus();
    const row = await page.locator(".gw-map > .gw-sq").evaluateAll((bs) => bs.filter((b) => b.offsetTop === bs[0].offsetTop).length);
    for (const [key, at] of [["ArrowRight", 2], ["ArrowDown", 2 + row], ["ArrowLeft", 1 + row], ["ArrowUp", 1], ["End", MEMBERS], ["Home", 1]]) {
      await page.keyboard.press(key);
      const now = await page.evaluate(() => [document.activeElement.dataset.key, [...document.querySelectorAll(".gw-map > .gw-sq")].indexOf(document.activeElement) + 1]);
      assert.equal(now[1], at, key);
      assert.deepEqual(await picked(), [+now[0].replace("issued-", "")]);
    }
    assert.equal(await page.locator('.gw-map > .gw-sq[tabindex="0"]').count(), 1);
    assert.equal(await find.getAttribute("aria-label"), "Search keys");
  });

  test(`${engine}: a key turned off or over its limit is crossed, and every key is once its issuer is off`, async (t) => {
    const keys = listed(12);
    Object.assign(keys.find((k) => k.id === "issued-4"), { off: true });
    const over = { period: "day", calls: 1, tokens: 9, cost: 0, tokenLimit: 5, tokensLeft: 0, spent: true, start: before(1), reset: before(-1) };
    Object.assign(keys.find((k) => k.id === "issued-6"), { used: over, usedAll: [over] });
    const { page, line, square, squares } = await open(t, engine, "en", 1100, { keys, usageHidden: true });
    assert.deepEqual(await squares(".x"), [4, 6]);
    await square(4).click();
    const said = await line.textContent();
    assert(said.startsWith(email(4) + "Off · Used 4 hours ago · until "), "no cost while usage is hidden: " + said);
    await square(6).click();
    assert((await line.textContent()).startsWith(email(6) + "Spent · "));
    keys[0].off = true;
    await page.evaluate(() => loadGatewayKeys());
    await page.waitForFunction(() => document.querySelectorAll(".gw-map > .gw-sq.x").length === 12);
    assert.equal(await square(1).getAttribute("title"), `${email(1)} · ${words.en.off}`);
  });

  test(`${engine}: a key of the user's own lands where it is moved, past the issued keys that aren't in the list`, async (t) => {
    const { page, events, own } = await open(t, engine, "en", 1100, { keys: listed(3) });
    await page.locator('#gatewayKeys .acc[data-key="laptop"]').focus();
    await page.keyboard.press("Alt+ArrowUp");
    await page.waitForFunction(() => document.querySelector("#gatewayKeys .acc[data-key]").dataset.key === "laptop");
    await page.waitForFunction(() => document.querySelector("#status")?.classList.contains("ok"));
    await page.evaluate(() => { document.querySelector("#status").className = "status"; });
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

  test(`${engine}: Connect offers none of the issued keys`, async (t) => {
    const { page } = await open(t, engine, "en", 1100, { keys: listed(3) });
    await page.locator("#connectKey").click();
    const offered = await page.locator(".proto-menu .pm-name").allTextContents();
    assert(offered.includes("Laptop"), offered.join());
    assert(!offered.some((n) => n.startsWith("aigo:")), offered.join());
  });
}
