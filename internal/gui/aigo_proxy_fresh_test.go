package gui

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/yetone/magpie/internal/netproxy"
	"github.com/yetone/magpie/internal/settings"
)

func TestAIGOProxyTestAlwaysDialsFresh(t *testing.T) {
	call, _ := proxiesRig(t)
	var currentIP atomic.Value
	currentIP.Store("198.51.100.10")
	proxy := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(rw, "fl=1\nip=%s\nloc=KR\n", currentIP.Load().(string))
	}))
	t.Cleanup(proxy.Close)

	oldURL := proxyTraceURL
	proxyTraceURL = "http://trace.example.invalid/cdn-cgi/trace"
	t.Cleanup(func() { proxyTraceURL = oldURL })

	base := &http.Transport{Proxy: netproxy.Func}
	dial := (&net.Dialer{}).DialContext
	var dials atomic.Int32
	base.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
		dials.Add(1)
		return dial(ctx, network, addr)
	}
	t.Cleanup(base.CloseIdleConnections)

	oldClient := proxyTestClient
	proxyTestClient = &http.Client{Transport: netproxy.Dispatch(base)}
	t.Cleanup(func() { proxyTestClient = oldClient })

	call("/api/proxies/save", `{"name":"Egress4","url":"`+proxy.URL+`"}`)
	id := settings.Load().Proxies[0].ID

	_, body1 := call("/api/proxies/test", `{"id":"`+id+`"}`)
	var out1 proxyTestJSON
	if err := json.Unmarshal([]byte(body1), &out1); err != nil || !out1.OK || out1.IP != "198.51.100.10" {
		t.Fatalf("first test: %s (%v)", body1, err)
	}

	currentIP.Store("203.0.113.20")
	_, body2 := call("/api/proxies/test", `{"id":"`+id+`"}`)
	var out2 proxyTestJSON
	if err := json.Unmarshal([]byte(body2), &out2); err != nil || !out2.OK || out2.IP != "203.0.113.20" {
		t.Fatalf("second test: %s (%v)", body2, err)
	}

	if got := dials.Load(); got != 2 {
		t.Fatalf("expected 2 fresh dials across 2 tests, got %d (pooled keep-alive connection was reused)", got)
	}
}

func TestAIGOProxyCheckAlwaysDialsFresh(t *testing.T) {
	direct := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		fmt.Fprint(rw, "fl=1\nip=198.51.100.7\nloc=KR\n")
	}))
	t.Cleanup(direct.Close)
	proxy := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		fmt.Fprint(rw, "fl=1\nip=203.0.113.9\nloc=KR\n")
	}))
	t.Cleanup(proxy.Close)

	oldURL := proxyTraceURL
	proxyTraceURL = "http://trace.example.invalid/cdn-cgi/trace"
	t.Cleanup(func() { proxyTraceURL = oldURL })

	base := &http.Transport{Proxy: netproxy.Func}
	dial := (&net.Dialer{}).DialContext
	var dials atomic.Int32
	base.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
		dials.Add(1)
		if addr == "trace.example.invalid:80" {
			addr = direct.Listener.Addr().String()
		}
		return dial(ctx, network, addr)
	}
	t.Cleanup(base.CloseIdleConnections)
	client := &http.Client{Transport: netproxy.Dispatch(base)}

	ctx := context.Background()
	for i := range 2 {
		got := checkProxy(ctx, client, netproxy.With(ctx, proxy.URL), true)
		if got.Through == nil || !got.Through.Proxied || got.Through.IP != "203.0.113.9" || got.Direct.IP != "198.51.100.7" {
			t.Fatalf("check %d unexpected: %+v", i, got)
		}
	}
	if got := dials.Load(); got != 4 {
		t.Fatalf("expected 4 fresh dials (2 proxy + 2 direct), got %d", got)
	}
}

func TestAIGOSavedProxyCheckExpiresAfterTTL(t *testing.T) {
	call, state := proxiesRig(t)
	client, proxyURL, _ := proxyCheckRig(t)
	oldClient := proxyTestClient
	proxyTestClient = client
	t.Cleanup(func() { proxyTestClient = oldClient })

	oldTTL := proxyTestTTL
	proxyTestTTL = 2 * time.Minute
	t.Cleanup(func() { proxyTestTTL = oldTTL })

	call("/api/proxies/save", `{"name":"Egress4","url":"`+proxyURL+`"}`)
	id := settings.Load().Proxies[0].ID
	call("/api/proxies/test", `{"id":"`+id+`"}`)

	if got := state().SavedProxies[0].Check; got == nil || !got.OK {
		t.Fatalf("expected fresh check to be returned, got %+v", got)
	}

	proxyTestsMu.Lock()
	c := proxyTests[id]
	c.At = time.Now().Add(-10 * time.Minute).Unix()
	proxyTests[id] = c
	proxyTestsMu.Unlock()

	if got := state().SavedProxies[0].Check; got != nil {
		t.Fatalf("expected stale cached check older than TTL to be omitted, got %+v", got)
	}
}
