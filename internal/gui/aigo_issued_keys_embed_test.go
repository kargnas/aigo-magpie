package gui

import (
	"io/fs"
	"strings"
	"testing"
)

func TestAIGOIssuedKeysMapEmbedded(t *testing.T) {
	for file, want := range map[string]string{
		"assets/plugins/gateway/keys.js":   "issuedMaps(box);",
		"assets/plugins/gateway/client.js": "!k.off && !k.issuer",
		"assets/app.css":                   ".gw-map {",
		"assets/i18n.js":                   `"Keys issued by {name} · {n}": "{name} 키로 발급한 키 · {n}개"`,
	} {
		raw, err := fs.ReadFile(assets, file)
		if err != nil {
			t.Fatalf("read %s: %v", file, err)
		}
		if !strings.Contains(string(raw), want) {
			t.Errorf("%s lacks %q (AGENTS-fork.md P5)", file, want)
		}
	}
}
