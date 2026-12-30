// aigomark.js: the AIGO logo beside what this fork changes for AIGO
// (AGENTS-fork.md, The AIGO Mark). why says what it is for and what it does.
const AIGO_LOGO = '<svg viewBox="100 100 824 824" width="14" height="14" aria-hidden="true"><rect x="100" y="100" width="824" height="824" rx="228" fill="#FFD21F"/><g fill="none" stroke="#17130A" stroke-width="84"><circle cx="352" cy="376" r="112"/><circle cx="672" cy="376" r="112"/><path d="M250 670H732V830"/></g><circle cx="378" cy="350" r="44" fill="#17130A"/><circle cx="698" cy="350" r="44" fill="#17130A"/></svg>';

window.aigoMark = (into, why) => {
  if (!into || into.querySelector(".aigo-mark")) return;
  const s = el("span", "aigo-mark");
  s.tabIndex = 0;
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", why);
  s.title = why;
  s.innerHTML = AIGO_LOGO;
  into.append(s);
};
