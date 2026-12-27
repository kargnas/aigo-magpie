// AIGO egress proxy picker for Magpie GUI.
// Lazy-imported from proxy inputs and Settings > Network > Saved proxies;
// silent no-op when Magpie is not behind AIGO or egressProxies is unset.
import "./aigomark.js";
import { displayMs } from "./proxies.js";

(function () {
  function normURL(u) {
    return String(u || "").trim().toLowerCase().replace(/\/+$/, "");
  }

  function cleanNote(s) {
    return String(s || "").replace(/[{}]/g, "");
  }

  function proxyURI(p) {
    if (!p) return "";
    return p.socks5Url || p.httpUrl || "";
  }

  function proxyTitle(p) {
    const dot = p.healthy ? "\u25cf" : "\u25cb";
    const where = p.healthy ? p.egressIp : t("Unreachable: {error}", { error: p.error || t("no answer") });
    const tag = p.tag ? " (" + p.tag + ")" : "";
    return dot + " :" + p.port + " \u00b7 " + where + tag;
  }

  function proxyNote(p) {
    if (!p.healthy) return cleanNote(proxyURI(p));
    const parts = [];
    if (typeof p.latencyMs === "number" && p.latencyMs >= 0) parts.push(p.latencyMs + " ms");
    const uri = proxyURI(p);
    if (uri) parts.push(uri);
    return cleanNote(parts.join(" \u00b7 "));
  }

  function defaultSavedName(p) {
    if (p.tag) return "aigo-" + p.port + " (" + p.tag + ")";
    return "aigo-" + p.port;
  }

  async function loadEgress(scan, signal) {
    const res = await fetch("/__aigo/egress-proxies" + (scan ? "/scan" : "?config=1"), {
      method: scan ? "POST" : "GET", signal, cache: "no-store",
      credentials: "same-origin", headers: { Accept: "application/json" },
    });
    if (!scan && res.status === 404) return { configured: false };
    if (!res.ok) throw new Error(res.status + " " + res.statusText);
    const data = await res.json();
    if (scan && (!data.configured || !Array.isArray(data.proxies) || data.proxies.some(p => typeof p.healthy !== "boolean" || (p.healthy && !p.egressIp)))) {
      throw new Error(t("The test couldn't run: {error}", { error: t("no answer") }));
    }
    return data;
  }

  function sortProxies(list) {
    return (list || []).slice().sort((a, b) => {
      if (!!a.healthy !== !!b.healthy) return a.healthy ? -1 : 1;
      return (a.port || 0) - (b.port || 0);
    });
  }

  window.aigoProxyAttach = function (container, addr, opts) {
    opts = opts || {};
    if (!addr || addr.dataset.aigoProxyBound === "1") return;
    loadEgress(false).then((data) => {
      if (!data.configured || !addr.isConnected || addr.dataset.aigoProxyBound === "1") return;
      addr.dataset.aigoProxyBound = "1";
      const btn = el("button", "text aigo-proxy-pick", "AIGO \u25be");
      btn.type = "button";
      btn.setAttribute("aria-haspopup", "menu");
      btn.title = "Pick an AIGO discovered egress proxy";
      if (opts.onPointerDown) btn.onpointerdown = opts.onPointerDown;

      (opts.after || addr).after(btn);
      const mark = window.aigoMarkAt(btn, "picker");
      const sync = () => {
        for (const x of [btn, mark]) {
          x.classList.toggle("off", addr.classList.contains("off"));
          x.classList.toggle("gone", addr.classList.contains("gone"));
          x.hidden = !!addr.hidden;
        }
      };
      sync();
      const mo = new MutationObserver(() => {
        if (!btn.isConnected) {
          mo.disconnect();
          return;
        }
        sync();
      });
      mo.observe(addr, { attributes: true, attributeFilter: ["class", "hidden"] });

      const openMenu = (d) => {
        const list = sortProxies(d.proxies);
        const menuOpts = list.map((p) => {
          const uri = proxyURI(p);
          return {
            v: uri || "__noop__",
            name: proxyTitle(p),
            literalName: true,
            note: proxyNote(p),
            title: uri || p.error || "",
          };
        });
        const rangeNote = d.host && d.portStart && d.portEnd
          ? d.host + ":" + d.portStart + "-" + d.portEnd
          : "";
        menuOpts.push({
          v: "__refresh__",
          name: "\u21bb Rescan egress proxies",
          literalName: true,
          note: cleanNote(rangeNote),
        });
        openProtoMenu(btn, menuOpts, (addr.value || "").trim(), (v) => {
          if (v === "__refresh__") return scanMenu();
          if (!v || v === "__noop__") return;
          addr.value = v;
          addr.dispatchEvent(new Event("input", { bubbles: true }));
          if (opts.nameInput && !opts.nameInput.value.trim()) {
            const matched = list.find((p) => proxyURI(p) === v);
            if (matched) {
              opts.nameInput.value = defaultSavedName(matched);
              opts.nameInput.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
          if (opts.onPick) opts.onPick(v);
        }, "AIGO egress proxies");
      };

      let scan;
      const scanMenu = async () => {
        scan?.abort();
        const controller = scan = new AbortController();
        const { signal } = controller;
        document.addEventListener("visibilitychange", () => controller.abort(), { signal });
        btn.disabled = true;
        btn.replaceChildren(el("span", "icon spin", svg(CLI_SPIN, 14)), t("Testing…"));
        try {
          const data = await loadEgress(true, signal);
          if (!btn.isConnected || signal.aborted || document.hidden) return;
          openMenu(data);
          const timer = setTimeout(() => controller.abort(), displayMs);
          signal.addEventListener("abort", () => {
            clearTimeout(timer);
            if (btn.classList.contains("open")) closeProtoMenu();
          });
        } catch (err) { if (!signal.aborted && btn.isConnected) statusTErr(err); }
        finally { btn.disabled = false; btn.textContent = "AIGO ▾"; }
      };
      btn.onclick = (e) => {
        e.stopPropagation();
        if (btn.classList.contains("open")) return closeProtoMenu();
        scanMenu();
      };
    }).catch(statusTErr);
  };

  window.aigoProxyImportBtn = function (valContainer, existingProxies, done, signal, checkSaved) {
    loadEgress(false, signal).then(async (config) => {
      if (!config.configured || signal.aborted) return;
      const data = await loadEgress(true, signal);
      if (signal.aborted || !data.configured || !valContainer.isConnected) return;
      if (valContainer.querySelector(".aigo-proxy-import")) return;
      const existingURLs = new Set();
      const existingNames = new Set();
      for (const ep of existingProxies || []) {
        existingURLs.add(normURL(ep.url));
        existingNames.add(String(ep.name || "").trim().toLowerCase());
      }
      const endpoints = new Set();
      for (let port = data.portStart; port <= data.portEnd; port++) {
        for (const protocol of ["socks5h", "http"]) endpoints.add(normURL(protocol + "://" + data.host + ":" + port));
      }
      for (const p of existingProxies) {
        if (!p.members?.length && endpoints.has(normURL(p.url))) checkSaved(p.id);
      }
      const candidates = (list) => sortProxies(list).filter((p) => {
        if (!p.healthy) return false;
        const uri = proxyURI(p);
        if (!uri) return false;
        if (existingURLs.has(normURL(uri))) return false;
        if (p.socks5Url && existingURLs.has(normURL(p.socks5Url))) return false;
        if (p.httpUrl && existingURLs.has(normURL(p.httpUrl))) return false;
        return true;
      });
      const missing = candidates(data.proxies);
      if (!missing.length) return;

      const btn = el("button", "text aigo-proxy-import", "Import AIGO (" + missing.length + ")");
      btn.type = "button";
      btn.title = "Save discovered healthy AIGO egress proxies into Magpie Saved Proxies";
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = "Importing\u2026";
        let lastNS = null;
        try {
          const fresh = await loadEgress(true, signal);
          const selected = new Set(missing.map(p => p.port));
          for (const p of candidates(fresh.proxies)) {
            if (!selected.has(p.port)) continue;
            const base = defaultSavedName(p);
            let name = base;
            let n = 2;
            while (existingNames.has(name.toLowerCase())) {
              name = base + " #" + n++;
            }
            existingNames.add(name.toLowerCase());
            lastNS = await writingPrefs(api("proxies/save", {
              id: "",
              name,
              url: proxyURI(p),
              user: "",
            }));
          }
          if (lastNS && done) done(lastNS);
          else renderSettings();
        } catch (err) {
          if (signal.aborted) return;
          statusTErr(err);
          btn.disabled = false;
          renderSettings();
        }
      };
      valContainer.append(btn);
    }).catch(err => { if (!signal.aborted) statusTErr(err); });
  };
})();
