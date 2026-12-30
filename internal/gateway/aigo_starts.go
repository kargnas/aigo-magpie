package gateway

import (
	"context"
	"runtime"
	"slices"
	"sync"
	"time"
)

// startQuick is how fast an interactive start comes up on a machine that has room for more of them at once.
const startQuick = 1500 * time.Millisecond

// startTurns is the interactive mode's starts. One goes at a time, as a pile of them on a slow machine came up too late,
// every one (#5579), until one has come up within startQuick: then most go at once, until one doesn't.
type startTurns struct {
	mu    sync.Mutex
	most  int
	quick bool
	going int
	line  []chan struct{}
}

// newStartTurns gives each start two CPUs, and no more than four starts a turn at once.
func newStartTurns() *startTurns {
	return &startTurns{most: min(max(runtime.GOMAXPROCS(0)/2, 1), 4)}
}

// take waits for a turn as long as ctx lasts, and returns what gives it back, told whether the start came up. waiting is
// called when there is no turn yet.
func (s *startTurns) take(ctx context.Context, waiting func()) (func(up bool), error) {
	turn := make(chan struct{})
	s.mu.Lock()
	s.line = append(s.line, turn)
	s.next()
	s.mu.Unlock()
	select {
	case <-turn:
		return s.release(time.Now()), nil
	default:
	}
	waiting()
	select {
	case <-turn:
		return s.release(time.Now()), nil
	case <-ctx.Done():
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if i := slices.Index(s.line, turn); i >= 0 {
		s.line = slices.Delete(s.line, i, i+1)
	} else {
		s.going--
		s.next()
	}
	return nil, ctx.Err()
}

func (s *startTurns) release(began time.Time) func(up bool) {
	return func(up bool) {
		s.mu.Lock()
		defer s.mu.Unlock()
		s.quick = (up || s.quick) && time.Since(began) < startQuick
		s.going--
		s.next()
	}
}

func (s *startTurns) next() {
	for len(s.line) > 0 && (s.going == 0 || s.quick && s.going < s.most) {
		close(s.line[0])
		s.line = s.line[1:]
		s.going++
	}
}
