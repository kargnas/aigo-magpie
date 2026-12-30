package gateway

import (
	"strings"
	"testing"

	"github.com/yetone/magpie/internal/provider"
)

// A provider's fast mode costs extra, so it stays off until a request asks
// for it: with nothing set, no other request starts one.
func TestAIGOClaudeFastOffUntilAsked(t *testing.T) {
	claudeSubscriptionFirstSays(t, "")
	if err := provider.SaveGroup(provider.Group{Name: "team", Members: []string{"claude/claude-opus-5-5"}}); err != nil {
		t.Fatal(err)
	}
	log := fastClaude(t)
	s := New()
	t.Cleanup(s.subscription.abortAll)
	asks := []struct{ name, path, body string }{
		{"messages", "/v1/messages", `{"model":"claude/claude-opus-5-5","max_tokens":50,"messages":[{"role":"user","content":"one"}]}`},
		{"messages at the standard speed", "/v1/messages", `{"model":"claude/claude-opus-5-5","speed":"standard","max_tokens":50,"messages":[{"role":"user","content":"two"}]}`},
		{"chat", "/v1/chat/completions", `{"model":"claude/claude-opus-5-5","service_tier":"auto","messages":[{"role":"user","content":"three"}]}`},
		{"responses", "/v1/responses", `{"model":"claude/claude-opus-5-5","service_tier":"default","input":"four"}`},
		{"group", "/v1/messages", `{"model":"group/team","max_tokens":50,"messages":[{"role":"user","content":"five"}]}`},
	}
	for i, a := range asks {
		r := postFrom(t, s, "claude", a.path, a.body)
		fast, lines := fastStarts(t, log)
		if len(fast) != i+1 || fast[i] {
			t.Fatalf("%s: started in fast mode %v:\n%s", a.name, fast, strings.Join(lines, "\n"))
		}
		if len(r.Tries) != 1 || r.Tries[0].Fast || r.Tries[0].Tier != "" {
			t.Fatalf("%s: traced %+v", a.name, r.Tries)
		}
	}
	postFrom(t, s, "claude", "/v1/messages", strings.Replace(asks[0].body, `"max_tokens"`, `"speed":"fast","max_tokens"`, 1))
	if fast, lines := fastStarts(t, log); len(fast) != len(asks)+1 || !fast[len(asks)] {
		t.Fatalf("asked fast, not started in it, so the checks above saw nothing:\n%s", strings.Join(lines, "\n"))
	}
}
