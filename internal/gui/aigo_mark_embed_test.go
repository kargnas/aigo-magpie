package gui

import (
	"io/fs"
	"strings"
	"testing"
)

func TestAIGOMarkEmbedded(t *testing.T) {
	for file, want := range map[string]string{
		"assets/icons/aigo.svg":          "<svg",
		"assets/aigomark.js":             "window.aigoMarkAt = function",
		"assets/aigoproxies.js":          `window.aigoMarkAt(btn, "picker")`,
		"assets/proxies.js":              `window.aigoMarkAt(box.previousElementSibling.firstElementChild, "proxies")`,
		"assets/plugins/gateway/keys.js": `window.aigoMarkAt(label, "keys")`,
		"assets/app.css":                 ".aigo-mark {",
		"assets/i18n.js":                 `"Added for AIGO": "AIGO를 위해 추가한 기능"`,
	} {
		raw, err := fs.ReadFile(assets, file)
		if err != nil {
			t.Errorf("read %s: %v", file, err)
			continue
		}
		if !strings.Contains(string(raw), want) {
			t.Errorf(`%s lacks %q (AGENTS-fork.md, "The AIGO Mark")`, file, want)
		}
	}
}
