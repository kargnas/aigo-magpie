package gateway

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/tidwall/gjson"

	"github.com/yetone/magpie/internal/provider"
)

// A Claude account's fast mode is billed as extra usage, so no request may
// start it: one that picks it, in any API's words, by the user's own pick or
// through a routing group, is answered at the usual speed with no error, and
// the model list offers none.
func TestAIGOClaudeAccountNeverRunsFast(t *testing.T) {
	const model = "claude/claude-opus-5-5"
	claudeSubscriptionFirstSays(t, "")
	log := fastClaude(t)
	s := New()
	t.Cleanup(s.subscription.abortAll)
	offered := func() []string {
		rec := httptest.NewRecorder()
		s.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/v1/models", nil))
		rows := gjson.Get(rec.Body.String(), "data").Array()
		if len(rows) == 0 {
			t.Fatalf("no model listed: %d %s", rec.Code, rec.Body)
		}
		var ids []string
		for _, m := range rows {
			if m.Get("service_tiers").Exists() {
				ids = append(ids, m.Get("id").String())
			}
		}
		return ids
	}

	// picks saved while the mode was on, which stay in the settings
	off := provider.AccountFastForTest()
	t.Cleanup(off)
	for _, err := range []error{
		provider.SetFastPick("codex", model, true),
		provider.SaveGroup(provider.Group{Name: "member", Members: []string{model}, Fast: []string{model}}),
		provider.SaveGroup(provider.Group{Name: "speed", Members: []string{model}, Speed: provider.SpeedFast}),
	} {
		if err != nil {
			t.Fatal(err)
		}
	}
	asked := `{"model":"` + model + `","speed":"fast","max_tokens":50,"messages":[{"role":"user","content":"zero"}]}`
	postFrom(t, s, "claude", "/v1/messages", asked)
	if fast, lines := fastStarts(t, log); len(fast) != 1 || !fast[0] || len(offered()) == 0 {
		t.Fatalf("with the mode on: started in it %v, offered on %q, so the checks below would see nothing:\n%s", fast, offered(), strings.Join(lines, "\n"))
	}
	off()

	// the list is kept until something on it changes
	if err := provider.SaveGroup(provider.Group{Name: "later", Members: []string{model}, Speed: provider.SpeedFast}); err != nil {
		t.Fatal(err)
	}
	if got := offered(); len(got) > 0 {
		t.Errorf("still offered on %q", got)
	}
	for i, a := range []struct{ name, agent, path, body string }{
		{"messages", "claude", "/v1/messages", strings.Replace(asked, "zero", "one", 1)},
		{"chat", "claude", "/v1/chat/completions", `{"model":"` + model + `","service_tier":"priority","messages":[{"role":"user","content":"two"}]}`},
		{"responses", "claude", "/v1/responses", `{"model":"` + model + `","service_tier":"priority","input":"three"}`},
		{"ultrafast", "claude", "/v1/responses", `{"model":"` + model + `","service_tier":"ultrafast","input":"four"}`},
		{"a pick", "codex", "/v1/responses", `{"model":"` + model + `","input":"five"}`},
		{"a group's fast member", "claude", "/v1/messages", `{"model":"group/member","max_tokens":50,"messages":[{"role":"user","content":"six"}]}`},
		{"a fast group", "claude", "/v1/messages", `{"model":"group/speed","speed":"fast","max_tokens":50,"messages":[{"role":"user","content":"seven"}]}`},
	} {
		r := postFrom(t, s, a.agent, a.path, a.body)
		fast, lines := fastStarts(t, log)
		if len(fast) != i+2 || fast[i+1] {
			t.Fatalf("%s: started in fast mode %v:\n%s", a.name, fast, strings.Join(lines, "\n"))
		}
		if len(r.Tries) != 1 || r.Tries[0].Fast || r.Tries[0].Tier != "" {
			t.Errorf("%s: traced %+v", a.name, r.Tries)
		}
	}
}
