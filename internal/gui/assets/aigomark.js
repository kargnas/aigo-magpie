// AIGO fork (AGENTS-fork.md, "The AIGO Mark"): the small AIGO logo at each
// thing this fork adds to magpie for AIGO. Pointed at or focused, it says why
// the thing is there, what its logic does and what magpie does without it. A
// change of that logic changes its words here in the same commit.
const SAID = {
  // P2, beside each AIGO button of a proxy field
  picker: () => [
    t("AIGO knows the egress proxies on its server, and each account can go out through its own. magpie has no list of them."),
    t("A click has AIGO test its proxies and lists the exit address and latency of each. The one you pick goes into the address field. In the top four rows of Settings › Network and sharing it is also saved and used at once. In a form it waits until you save. The button is there only when AIGO serves this page."),
    t("You type the address of each proxy."),
  ],
  // P2's import and P3, at Settings › Network › Proxies
  proxies: () => [
    t("AIGO sends accounts out through different proxies, so you need to see which address each proxy leaves from."),
    t("Test makes a new connection through the proxy and shows the latency, the exit address and the region for 30 seconds. When AIGO serves this page, opening it has AIGO test all its proxies. The saved ones among them are tested at once and every 30 seconds while the page is open. Import AIGO saves the ones that work and aren't saved yet."),
    t("magpie tests a proxy only when you click Test or save it. It may reuse a connection, keeps the last result on the row and tells the exit address only in a tooltip."),
  ],
  // P1 and P5, at the map of the issued keys
  keys: () => [
    t("AIGO issues a gateway key for each of its members. The page has to stay readable with hundreds of them, and each key must stay off every account that AIGO didn't give that key."),
    t("Each issued key is a square here, not a row, and Connect doesn't offer it. A square tells whose key it is, when it was last used, today's cost and when it expires. It has no switch or menu, because AIGO replaces a key that is changed here. A key whose accounts include */- uses only the accounts it names. Every other account is closed to it, one added later too, and when models are picked for it, so is every other model."),
    t("Each issued key has a row with its switch, limit and other settings. magpie refuses */-, and a key's accounts limit only the providers they name: the key could use every account of any other provider its models reach, and an account named could add all models of its provider."),
  ],
};

let shown = null;
function hide() {
  shown?.abort();
  shown = null;
}
function show(mark) {
  hide();
  const { signal } = (shown = new AbortController());
  const tip = el("div", "set-hint on aigo-tip");
  tip.setAttribute("role", "tooltip");
  mark.said.forEach((s, i) => tip.append(el("p", i ? "" : "whole", s)));
  document.body.append(tip);
  placeMenu(tip, mark);
  signal.addEventListener("abort", () => tip.remove());
  document.addEventListener("keydown", hide, { capture: true, signal });
  // a key that moves focus to a logo out of sight scrolls it in: its words follow
  document.addEventListener("scroll", () => (document.activeElement === mark ? tip.placed() : hide()), { capture: true, signal });
  // a mark drawn away under a still pointer gets no mouseleave
  document.addEventListener("pointermove", () => mark.isConnected || hide(), { signal });
}

// aigoMarkAt puts the logo of what after node, once: drawn again, it keeps
// its place and says its words in the language of now
window.aigoMarkAt = function (node, what) {
  let mark = node.nextElementSibling;
  if (!mark?.matches(".aigo-mark")) {
    mark = el("span", "aigo-mark");
    mark.tabIndex = 0;
    mark.setAttribute("role", "img");
    mark.dataset.ownTip = "";
    const logo = el("img");
    logo.src = "icons/aigo.svg";
    logo.alt = "";
    logo.draggable = false;
    mark.append(logo);
    mark.onmouseenter = mark.onfocus = () => show(mark);
    mark.onmouseleave = mark.onblur = hide;
    // a click leaves the focus in the field beside it, which saves as it is left
    mark.onmousedown = (e) => e.preventDefault();
    node.after(mark);
  }
  const [why, does, without] = SAID[what]();
  mark.said = [t("Added for AIGO"), t("Why: {text}", { text: why }), t("What it does: {text}", { text: does }), t("Without it: {text}", { text: without })];
  mark.setAttribute("aria-label", mark.said.join("\n"));
  return mark;
};
