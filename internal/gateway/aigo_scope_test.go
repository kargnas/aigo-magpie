package gateway

import (
	"encoding/json"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/yetone/magpie/internal/access"
	"github.com/yetone/magpie/internal/provider"
)

// A key AIGO issues (AIGO fork) over KeysPath, under a key that names no
// account, its accounts closed by access.ClosedList: on every route through
// a routing group, streamed or not, the one account it names refusing is
// the answer, never the provider's other account, another provider, or one
// signed in after the key was issued; closed to no account, it reaches no
// provider at all. The same key unclosed is served past them, as ever.
func TestAIGOClosedScope(t *testing.T) {
	relay, other := groupAccountsSetup(t)
	t.Setenv("MAGPIE_ADDR", "")
	work := "relay/" + provider.KeyID("sk-work")
	keys, secrets := newCaller(t, "AIGO")
	if _, err := access.Update("issuer-key", access.Change{Key: keys[0].ID, Issues: true}); err != nil {
		t.Fatal(err)
	}
	chain := provider.Group{Name: "Chain", Routing: provider.Ordered, Patience: provider.PatienceOff, Members: []string{"relay/m", "other/m"}}
	if err := provider.SaveGroup(chain); err != nil {
		t.Fatal(err)
	}
	h := lanGuard(New().Handler())
	issue := func(accounts ...string) string {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"ttl": "1h", "models": []string{"group/chain"}, "accounts": accounts})
		k := issuedFrom(t, keysCall(h, "POST", KeysPath, fromThere, secrets[0], string(body)))
		if !slices.Equal(k.Accounts, accounts) {
			t.Fatalf("issued with accounts %v, asked for %v", k.Accounts, accounts)
		}
		return k.Key
	}
	open, closed, none := issue(work), issue(work, access.ClosedList), issue(access.ClosedList)

	// a provider signed in after the keys were issued, routed right after relay
	late := &keyedUpstream{}
	lu := httptest.NewServer(late)
	t.Cleanup(lu.Close)
	if err := provider.Save(provider.Provider{ID: "late", Name: "Late", Chat: lu.URL + "/v1", Anthropic: lu.URL, Key: "sk-late", Models: []string{"m"}}); err != nil {
		t.Fatal(err)
	}
	chain.Members = []string{"relay/m", "late/m", "other/m"}
	if err := provider.SaveGroup(chain); err != nil {
		t.Fatal(err)
	}

	relay.refuse = map[string]bool{"sk-work": true}
	for _, c := range []struct {
		name      string
		key       string
		code      int
		askedWork bool
		spilled   bool
	}{
		{"unclosed", open, 200, true, true},
		{"closed to sk-work", closed, 429, true, false},
		{"closed to none", none, 403, false, false},
	} {
		for _, rt := range groupRoutes("group/chain")[:6] {
			noRests()
			relay.reset()
			other.reset()
			late.reset()
			w := keysCall(h, "POST", rt[0], fromThere, c.key, rt[1])
			route := rt[0] + map[bool]string{true: " streamed"}[strings.Contains(rt[1], `"stream":true`)]
			asked := relay.asked()
			t.Logf("%s, %s: %d relay=%v late=%v other=%v", c.name, route, w.Code, asked, late.asked(), other.asked())
			if w.Code != c.code {
				t.Errorf("%s %s: answered %d, want %d: %.300s", c.name, route, w.Code, c.code, w.Body.String())
			}
			if slices.Contains(asked, "sk-mine") {
				t.Errorf("%s %s: relay's other key was asked: %v", c.name, route, asked)
			}
			if slices.Contains(asked, "sk-work") != c.askedWork {
				t.Errorf("%s %s: sk-work asked %v, want %v", c.name, route, asked, c.askedWork)
			}
			if spilled := len(late.asked())+len(other.asked()) > 0; spilled != c.spilled {
				t.Errorf("%s %s: late %v and other %v asked, want spilled %v", c.name, route, late.asked(), other.asked(), c.spilled)
			}
		}
	}
}
