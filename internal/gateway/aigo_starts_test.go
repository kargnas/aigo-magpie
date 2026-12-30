package gateway

import (
	"context"
	"sync"
	"testing"
	"testing/synctest"
	"time"
)

// startsAsked asks n starts of s at once, each taking took to come up, and returns how many were coming up together at
// most and when the last was up.
func startsAsked(t *testing.T, s *startTurns, n int, took time.Duration, up bool) (together int, last time.Duration) {
	t.Helper()
	began, going := time.Now(), 0
	var mu sync.Mutex
	var wg sync.WaitGroup
	for range n {
		wg.Go(func() {
			release, err := s.take(t.Context(), func() {})
			if err != nil {
				t.Error(err)
				return
			}
			mu.Lock()
			going++
			together = max(together, going)
			mu.Unlock()
			time.Sleep(took)
			mu.Lock()
			going--
			mu.Unlock()
			release(up)
		})
	}
	wg.Wait()
	return together, time.Since(began)
}

// Five conversations started at once waited for each other in one line, the fifth for the four before it. Once one
// start came up quickly the others go together, and where one didn't they go one at a time, as a pile of them on a slow
// machine all came up too late (#5579). A start that failed says nothing of how quick the machine is.
func TestAIGOQuickStartsGoTogether(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		s := &startTurns{most: 4}
		for _, c := range []struct {
			took     time.Duration
			up       bool
			together int
			last     time.Duration
		}{
			{600 * time.Millisecond, false, 1, 3 * time.Second},
			{600 * time.Millisecond, true, 4, 1200 * time.Millisecond},
			{600 * time.Millisecond, true, 4, 1200 * time.Millisecond},
			{3 * time.Second, true, 4, 6 * time.Second},
			{3 * time.Second, true, 1, 15 * time.Second},
			{600 * time.Millisecond, true, 4, 1200 * time.Millisecond},
		} {
			if together, last := startsAsked(t, s, 5, c.took, c.up); together != c.together || last != c.last {
				t.Fatalf("starts of %v, up %v: %d together, the last ended after %v; want %d and %v", c.took, c.up, together, last, c.together, c.last)
			}
		}
	})
}

func TestAIGOStartGivenUpLeavesTheLine(t *testing.T) {
	s := &startTurns{most: 1}
	release, err := s.take(t.Context(), func() { t.Error("the first start waited") })
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	if _, err := s.take(ctx, cancel); err != context.Canceled {
		t.Fatalf("a caller gone while it waited had %v", err)
	}
	release(true)
	again, err := s.take(t.Context(), func() { t.Error("a start waited for one that was given up") })
	if err != nil {
		t.Fatal(err)
	}
	again(true)
	if s.going != 0 || len(s.line) != 0 {
		t.Fatalf("%d starts going and %d in line with none asked", s.going, len(s.line))
	}
}

// Only a start whose Claude Code came up tells that the machine is quick: a helper that failed at once let four more
// start together where none had come up.
func TestAIGOOnlyAStartThatCameUpIsQuick(t *testing.T) {
	for hold, quick := range map[string]bool{"": true, "exit 1": false} {
		tuiStarts.mu.Lock()
		tuiStarts.quick = false
		tuiStarts.mu.Unlock()
		h, started := tuiHelperHarness(t, hold)
		code, msg := h.askCode("rules", "hi")
		tuiStarts.mu.Lock()
		got := tuiStarts.quick
		tuiStarts.mu.Unlock()
		if helperStarts(started) == 0 || (code == 200) != quick || got != quick {
			t.Fatalf("a helper that runs %q: %d %s, taken for quick: %v", hold, code, msg, got)
		}
	}
}
