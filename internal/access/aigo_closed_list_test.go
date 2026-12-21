package access

import (
	"slices"
	"testing"
	"time"

	"github.com/yetone/magpie/internal/provider"
)

// A key's list closed by ClosedList (AIGO fork) uses the accounts it names
// and no other provider's, a key issued under it as well, whichever of the
// two lists holds the entry, and is let no model of a provider it names no
// account of.
func TestClosedListHoldsIssuedKeys(t *testing.T) {
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	for _, p := range []provider.Provider{
		{ID: "relay", Name: "Relay", Chat: "http://127.0.0.1:1/v1", Keys: []provider.KeyAccount{{Key: "sk-1"}, {Key: "sk-2"}}},
		{ID: "other", Name: "Other", Chat: "http://127.0.0.1:1/v1", Keys: []provider.KeyAccount{{Key: "sk-o"}}},
	} {
		if err := provider.Save(p); err != nil {
			t.Fatal(err)
		}
	}
	k1, k2, ko := provider.KeyID("sk-1"), provider.KeyID("sk-2"), provider.KeyID("sk-o")
	if out, err := CleanAccounts([]string{" */- ", "relay/" + k1, ClosedList}); err != nil || !slices.Equal(out, []string{ClosedList, "relay/" + k1}) {
		t.Fatalf("kept %v, %v", out, err)
	}

	issuer, _ := addKey(t, "Issuer")
	if _, err := Update("issuer-key", Change{Key: issuer, Issues: true}); err != nil {
		t.Fatal(err)
	}
	holdIssuer := func(accounts ...string) {
		t.Helper()
		if _, err := Update("accounts-key", Change{Key: issuer, Accounts: accounts}); err != nil {
			t.Fatal(err)
		}
	}
	issue := func(models []string, accounts ...string) string {
		t.Helper()
		k, err := IssueKey(Issue{TTL: time.Hour, Models: models, Accounts: accounts, Issuer: issuer})
		if err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(k.Accounts, accounts) {
			t.Fatalf("issued with %v, asked %v", k.Accounts, accounts)
		}
		return k.Key
	}
	check := func(secret string) Identity {
		t.Helper()
		who, err := Check(secret)
		if err != nil {
			t.Fatal(err)
		}
		return who
	}
	type use struct {
		pid, ref string
		want     bool
	}
	expect := func(name, secret string, uses ...use) Identity {
		t.Helper()
		who := check(secret)
		for _, u := range uses {
			if got := who.AllowsAccount(u.pid, u.ref); got != u.want {
				t.Errorf("%s: %s/%s allowed %v, want %v (accounts %v)", name, u.pid, u.ref, got, u.want, who.Accounts)
			}
		}
		return who
	}

	one := expect("closed to one account", issue(nil, "relay/"+k1, ClosedList),
		use{"relay", k1, true}, use{"relay", k2, false}, use{"other", ko, false}, use{"later", "acct", false}, use{"local", "", false})
	if !one.Allows("relay/m") || one.Allows("other/m") {
		t.Errorf("closed to one account, no model named: models %v", one.Models)
	}
	none := expect("closed to none", issue(nil, ClosedList), use{"relay", k1, false}, use{"other", ko, false})
	if none.Allows("relay/m") || none.Allows("other/m") {
		t.Errorf("closed to none, no model named: models %v", none.Models)
	}
	grouped := check(issue([]string{"group/g1"}, "relay/"+k1, ClosedList))
	if !grouped.Allows("group/g1") || grouped.Allows("relay/m") || grouped.Allows("other/m") {
		t.Errorf("closed key with explicit group model widened: models %v", grouped.Models)
	}

	// the issuer held to one account: a child closed to none stays so
	holdIssuer("relay/" + k1)
	expect("closed to none, issuer held", issue([]string{"relay/m"}, ClosedList), use{"relay", k1, false}, use{"other", ko, false})

	// the issuer closed after it issued: its children use none of what it may not
	holdIssuer()
	other := issue([]string{"relay/m", "other/m"}, "other/"+ko)
	unnamed := issue(nil)
	holdIssuer("relay/"+k1, ClosedList)
	expect("issuer closed after", other, use{"other", ko, false}, use{"relay", k1, true}, use{"relay", k2, false})
	expect("no accounts, issuer closed after", unnamed, use{"relay", k1, true}, use{"relay", k2, false}, use{"other", ko, false})
	if _, err := IssueKey(Issue{TTL: time.Hour, Accounts: []string{"other/" + ko}, Issuer: issuer}); err == nil {
		t.Error("issued an account its closed issuer may not use")
	}
	expect("closed under a closed issuer", issue(nil, "relay/"+k1, ClosedList), use{"relay", k1, true}, use{"other", ko, false})
}
