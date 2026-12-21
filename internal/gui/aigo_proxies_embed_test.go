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
	for _, want := range []string{"/__aigo/egress-proxies", "aigoProxyAttach", "aigoProxyImportBtn"} {
		if !strings.Contains(body, want) {
			t.Errorf("assets/aigoproxies.js missing %q", want)
		}
	}
}
