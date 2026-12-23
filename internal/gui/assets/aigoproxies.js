// AIGO egress proxy picker for Magpie GUI.
// Lazy-imported from proxy inputs and Settings > Network > Saved proxies;
// silent no-op when Magpie is not behind AIGO or egressProxies is unset.
(function () {
  const CACHE_MS = 15000;
  let cache = null;
  let inFlight = null;
  const synced = {};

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
    const where = p.egressIp || (p.healthy ? "ok" : "unreachable");
    const tag = p.tag ? " (" + p.tag + ")" : "";
    return dot + " :" + p.port + " \u00b7 " + where + tag;
  }

  function proxyNote(p) {
    if (!p.healthy) return cleanNote(p.error || "unreachable");
    const parts = [];
    if (typeof p.latencyMs === "number" && p.latencyMs >= 0) parts.push(p.latencyMs + " ms");
    const uri = proxyURI(p);
    if (uri) parts.push(uri);
    return cleanNote(parts.join(" \u00b7 "));
  }

  function defaultSavedName(p) {
    if (p.tag) return "aigo-" + p.port + " (" + p.tag + ")";
    if (p.egressIp) return "aigo-" + p.port + " (" + p.egressIp + ")";
    return "aigo-" + p.port;
  }

  function loadEgress(force) {
    if (!force && cache && Date.now() - cache.at < CACHE_MS) {
      return Promise.resolve(cache.data);
    }
    if (!force && inFlight) return inFlight;
    const url = force ? "/__aigo/egress-proxies/scan" : "/__aigo/egress-proxies";
    const req = fetch(url, {
      method: force ? "POST" : "GET",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    })
      .then((res) => (res.ok ? res.json() : { configured: false, proxies: [] }))
      .then((data) => {
        const out = data && data.configured
          ? data
          : { configured: false, proxies: [] };
        cache = { at: Date.now(), data: out };
        return out;
      })
      .catch(() => {
        const out = { configured: false, proxies: [] };
        cache = { at: Date.now(), data: out };
        return out;
      });
    if (!force) {
      inFlight = req.finally(() => { inFlight = null; });
      return inFlight;
    }
    return req;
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

      const sync = () => {
        btn.classList.toggle("off", addr.classList.contains("off"));
        btn.classList.toggle("gone", addr.classList.contains("gone"));
        btn.hidden = !!addr.hidden;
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
          if (v === "__refresh__") {
            btn.disabled = true;
            loadEgress(true).then(
              (fresh) => {
                btn.disabled = false;
                if (btn.isConnected) openMenu(fresh);
              },
              () => { btn.disabled = false; }
            );
            return;
          }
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

      btn.onclick = (e) => {
        e.stopPropagation();
        loadEgress(false).then((d) => {
          if (btn.isConnected) openMenu(d);
        });
      };

      (opts.after || addr).after(btn);
    });
  };

  window.aigoProxyImportBtn = function (valContainer, existingProxies, done) {
    if (!valContainer) return;
    loadEgress(false).then((data) => {
      if (!data.configured || !valContainer.isConnected) return;
      if (valContainer.querySelector(".aigo-proxy-import")) return;
      const existingURLs = new Set();
      const existingNames = new Set();
      for (const ep of existingProxies || []) {
        existingURLs.add(normURL(ep.url));
        existingNames.add(String(ep.name || "").trim().toLowerCase());
      }
      const missing = sortProxies(data.proxies).filter((p) => {
        if (!p.healthy) return false;
        const uri = proxyURI(p);
        if (!uri) return false;
        if (existingURLs.has(normURL(uri))) return false;
        if (p.socks5Url && existingURLs.has(normURL(p.socks5Url))) return false;
        if (p.httpUrl && existingURLs.has(normURL(p.httpUrl))) return false;
        return true;
      });
      if (!missing.length) return;

      const btn = el("button", "text aigo-proxy-import", "Import AIGO (" + missing.length + ")");
      btn.type = "button";
      btn.title = "Save discovered healthy AIGO egress proxies into Magpie Saved Proxies";
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = "Importing\u2026";
        let lastNS = null;
        try {
          for (const p of missing) {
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
          statusTErr(err);
          btn.disabled = false;
          renderSettings();
        }
      };
      valContainer.append(btn);
    });
  };

  window.aigoProxySyncSaved = function (existingProxies, proxyChecks, testFn) {
    if (!existingProxies || !existingProxies.length || typeof testFn !== "function") return;
    loadEgress(false).then((data) => {
      if (!data.configured || !Array.isArray(data.proxies) || !data.proxies.length) return;
      const byURL = new Map();
      for (const ep of data.proxies) {
        if (ep.socks5Url) byURL.set(normURL(ep.socks5Url), ep);
        if (ep.httpUrl) byURL.set(normURL(ep.httpUrl), ep);
      }
      const snapAt = data.checkedAt ? Math.floor(Date.parse(data.checkedAt) / 1000) : 0;
      const toRetest = [];
      for (const p of existingProxies) {
        if (!p || !p.id || p.members?.length) continue;
        const ep = byURL.get(normURL(p.url));
        if (!ep) continue;
        const chk = proxyChecks && proxyChecks[p.id];
        if (chk && chk.busy) continue;
        const out = (chk && chk.out) || p.check;
        const outAt = Number(out && out.at) || 0;
        const missing = !out;
        const ipChanged = !!(ep.egressIp && out && out.ok && out.ip && out.ip !== ep.egressIp);
        const healthChanged = !!(out && Boolean(out.ok) !== Boolean(ep.healthy));
        const older = snapAt > 0 && outAt < snapAt;
        if (!missing && !ipChanged && !healthChanged && !older) continue;
        const key = snapAt + "|" + (ep.egressIp || "") + "|" + (ep.healthy ? "1" : "0");
        if (synced[p.id] === key) continue;
        synced[p.id] = key;
        toRetest.push(p.id);
      }
      for (const id of toRetest) testFn(id);
    });
  };
})();
