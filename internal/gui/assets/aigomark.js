// AIGO fork (AGENTS-fork.md, "The AIGO Mark"): the small AIGO logo at each
// thing this fork adds to magpie for AIGO. Pointed at or focused, it says why
// the thing is there and what its logic does. A change of that logic changes
// its words here in the same commit.
const SAID = {
  // P2, beside each AIGO button of a proxy field
  picker: () => [
    t("AIGO knows the egress proxies on its server, and each account can go out through its own. magpie has no list of them, so their addresses had to be typed."),
    t("A click has AIGO test its proxies and lists the exit address and latency of each. The one you pick goes into the address field. The button is there only when AIGO serves this page. Without it, you type the address."),
  ],
  // P2's import and P3, at Settings › Network › Proxies
  proxies: () => [
    t("AIGO sends accounts out through different proxies, so you need to see which address each proxy leaves from."),
    t("Test makes a new connection through the proxy and shows the latency, the exit address and the region for 30 seconds. AIGO's own proxies are tested again every 30 seconds while this page is open. Import AIGO saves the ones that work and aren't saved yet. Without this, magpie may reuse a connection, keeps the last result on the row and tells the exit address only in a tooltip."),
  ],
  // P1 and P5, at the map of the issued keys
  keys: () => [
    t("AIGO issues a gateway key for each of its members, so this page would list as many keys as AIGO has members. Each of those keys must stay off every account that AIGO didn't give it."),
    t("The issued keys are drawn as a map instead of rows, and Connect doesn't offer them. A key whose accounts include */- uses only the accounts it names: none of a provider the list leaves out, not even one added later, and no model beyond the ones picked for it. Without this, such a key may use every account of a provider its list leaves out."),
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
  for (const type of ["scroll", "keydown"]) document.addEventListener(type, hide, { capture: true, signal });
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
    node.after(mark);
  }
  const [why, does] = SAID[what]();
  mark.said = [t("Added for AIGO"), t("Why: {text}", { text: why }), t("What it does: {text}", { text: does })];
  mark.setAttribute("aria-label", mark.said.join("\n"));
  return mark;
};
