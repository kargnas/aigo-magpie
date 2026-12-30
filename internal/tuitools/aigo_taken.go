package tuitools

import (
	"encoding/json"
	"strconv"
	"sync/atomic"
	"time"
)

// Claude Code reads a server's tools and puts them to use later, in a batch a 16ms timer runs (2.1.337), and tells no
// one: a message sent in between is answered without the tools. takeUp has Claude Code show that the batch has run.
// Claude Code reads the list again only once the first tools are on their way into the batch. A ping sent after the
// batch was due is answered after the timers that were due, on the same event loop, however slow that loop is.
var (
	batchDue   = 50 * time.Millisecond
	askAgain   = 10 * time.Millisecond
	takeUpMost = 5 * time.Second
)

type takeUp struct {
	send   func(any)
	awaits bool
	claude atomic.Bool
	lists  atomic.Int32
	again  chan struct{}
	pings  int
	pongs  chan string
}

func newTakeUp(send func(any), awaited bool) *takeUp {
	return &takeUp{send: send, awaits: awaited, again: make(chan struct{}, 1), pongs: make(chan string, 1)}
}

func (t *takeUp) client(initialize json.RawMessage) {
	var p struct {
		ClientInfo struct {
			Name string `json:"name"`
		} `json:"clientInfo"`
	}
	_ = json.Unmarshal(initialize, &p)
	t.claude.Store(t.awaits && p.ClientInfo.Name == "claude-code")
}

// listed is told of each tools/list answered, and calls usable once Claude Code can use the tools.
func (t *takeUp) listed(usable func()) {
	if t.lists.Add(1) > 1 {
		tick(t.again, struct{}{})
		return
	}
	if t.claude.Load() {
		t.wait()
	}
	usable()
}

func (t *takeUp) wait() {
	most := time.After(takeUpMost)
	for relisted := false; !relisted; {
		if !t.ping(most) {
			return
		}
		t.send(map[string]any{"jsonrpc": "2.0", "method": "notifications/tools/list_changed"})
		select {
		case <-t.again:
			relisted = true
		case <-time.After(askAgain):
		case <-most:
			return
		}
	}
	select {
	case <-time.After(batchDue):
		t.ping(most)
	case <-most:
	}
}

func (t *takeUp) ping(most <-chan time.Time) bool {
	t.pings++
	id := "taken-" + strconv.Itoa(t.pings)
	t.send(map[string]any{"jsonrpc": "2.0", "id": id, "method": "ping"})
	for {
		select {
		case got := <-t.pongs:
			if got == id {
				return true
			}
		case <-most:
			return false
		}
	}
}

// answered takes req when it is the answer to a ping.
func (t *takeUp) answered(req rpcRequest) bool {
	var id string
	if req.Method != "" || json.Unmarshal(req.ID, &id) != nil {
		return false
	}
	tick(t.pongs, id)
	return true
}

func tick[T any](c chan T, v T) {
	select {
	case c <- v:
	default:
	}
}
