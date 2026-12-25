package budget

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/yetone/magpie/internal/access"
	"github.com/yetone/magpie/internal/usage"
)

func TestAIGOKeyLastUsed(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(home, ".config"))
	t.Setenv("XDG_CACHE_HOME", filepath.Join(home, ".cache"))
	Forget()
	t.Cleanup(Forget)
	now := time.Now().Truncate(time.Second)
	issuer, issued, idle := access.Key{ID: "issuer"}, access.Key{ID: "issued", Issuer: "issuer"}, access.Key{ID: "idle", Issuer: "issuer"}
	call := func(at time.Time, provider string, status int) {
		Append(usage.Record{Time: at, Provider: provider, Model: "m", Input: 1, Status: status, CallerKeyID: issued.ID, CallerIssuerID: issuer.ID})
	}
	check := func(want time.Time) {
		t.Helper()
		_, spend := AllWithSpend([]access.Key{issuer, issued, idle}, now)
		if !spend[0].Last.Equal(want) || !spend[1].Last.Equal(want) || !spend[2].Last.IsZero() {
			t.Fatalf("last used: issuer %v, issued %v, idle %v; want %v, %v and none", spend[0].Last, spend[1].Last, spend[2].Last, want, want)
		}
	}
	call(now.Add(-time.Hour), "p", 200)
	call(now.Add(-40*24*time.Hour), "p", 200)
	call(now.Add(-time.Minute), "", 401) // turned away by the gateway
	check(now.Add(-time.Hour))
	call(now, "p", 200)
	check(now)
}
