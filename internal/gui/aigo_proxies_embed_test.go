package gui

import (
	"io/fs"
	"strings"
	"testing"
)

func TestAIGOProxiesAssetEmbedded(t *testing.T) {
	raw, err := fs.ReadFile(assets, "assets/aigoproxies.js")
	if err != nil {
		t.Fatalf("read assets/aigoproxies.js: %v", err)
	}
	body := string(raw)
	for _, want := range []string{"/__aigo/egress-proxies", "aigoProxyAttach", "aigoProxyImportBtn", "aigoProxySyncSaved"} {
		if !strings.Contains(body, want) {
			t.Errorf("assets/aigoproxies.js missing %q", want)
		}
	}
	proxiesRaw, err := fs.ReadFile(assets, "assets/proxies.js")
	if err != nil {
		t.Fatalf("read assets/proxies.js: %v", err)
	}
	if !strings.Contains(string(proxiesRaw), "aigoProxySyncSaved") {
		t.Errorf("assets/proxies.js missing aigoProxySyncSaved call")
	}
	if !strings.Contains(string(proxiesRaw), `el("div", "sub say")`) {
		t.Errorf("assets/proxies.js saved-proxy row must use 'sub say' so proxy test results stay visible under @media (hover: hover)")
	}
	if !strings.Contains(string(proxiesRaw), `el("span", out.ok ? "proxy-ok" : "", proxyCheckLine(out))`) {
		t.Errorf("assets/proxies.js must draw a passed proxy check as a .proxy-ok green dot, not the word")
	}
	appRaw, err := fs.ReadFile(assets, "assets/app.js")
	if err != nil {
		t.Fatalf("read assets/app.js: %v", err)
	}
	if !strings.Contains(string(appRaw), `I18N[locale]?.["proxy: Saved"] ?? t("Saved")`) {
		t.Errorf("assets/app.js withSavedMode must use disambiguated 'proxy: Saved' label")
	}
	i18nRaw, err := fs.ReadFile(assets, "assets/i18n.js")
	if err != nil {
		t.Fatalf("read assets/i18n.js: %v", err)
	}
	if !strings.Contains(string(i18nRaw), `"proxy: Saved": "프리셋"`) {
		t.Errorf("assets/i18n.js missing Korean 'proxy: Saved' translation")
	}
}
