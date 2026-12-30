package gui

import (
	"io/fs"
	"strings"
	"testing"
)

// The AIGO logo beside Spend extra usage says why a Claude account has no
// fast mode here, in every language (AGENTS-fork.md P8).
func TestAIGOFastMarkEmbedded(t *testing.T) {
	read := func(name string) string {
		b, err := fs.ReadFile(assets, "assets/"+name)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	if !strings.Contains(read("aigomark.js"), "window.aigoMark") {
		t.Error("aigomark.js draws no logo")
	}
	_, call, ok := strings.Cut(read("egress.js"), `aigoMark($("#claudeExtraRow .name"), t(`)
	if !ok {
		t.Fatal("egress.js puts no AIGO logo beside Spend extra usage")
	}
	key, _, _ := strings.Cut(call, `))`)
	if n := strings.Count(read("i18n.js"), key+": "); n != 5 {
		t.Errorf("the logo's text has %d translations, want 5", n)
	}
}
