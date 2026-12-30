package gateway

import (
	"encoding/json"
	"testing"
	"testing/synctest"
	"time"
)

// Results that no run here can be waiting for, as after a restart, go on in a new run at once. They still wait for a run
// that told the client their call a moment ago and hasn't made it, and, where another request brought them first, for
// the call's session line: without it no branch is found, and the new run is told the conversation with none of its
// cache.
func TestAIGOResultsWaitOnlyWhereItHelps(t *testing.T) {
	asked := func(id string) *Request {
		return &Request{Messages: []Message{
			{Role: "user", Parts: []Part{{Kind: Text, Text: "list the files"}}},
			{Role: "assistant", Parts: []Part{{Kind: ToolCall, CallID: id, Name: "Bash", Args: json.RawMessage(`{"command":"ls"}`)}}},
			{Role: "user", Parts: []Part{{Kind: ToolResult, CallID: id, Text: "a.txt"}}},
		}}
	}
	bash := []shownCall{{id: "call", name: "Bash", args: `{"command":"ls"}`}}
	for _, c := range []struct {
		name  string
		run   *subscriptionRun
		later func(*subscriptionBridge, *subscriptionRun) // 90ms on
		how   string
		took  time.Duration
	}{
		{"no run", nil, nil, noRunWaiting, 0},
		{"a run that told another call", &subscriptionRun{shown: []shownCall{{id: "other", name: "Bash", args: `{"command":"pwd"}`}}}, nil, noRunWaiting, 0},
		{"a run that ended", &subscriptionRun{closed: true, shown: bash}, nil, noRunWaiting, 0},
		{"a run about to call", &subscriptionRun{shown: bash}, func(b *subscriptionBridge, run *subscriptionRun) { b.calls["call"] = run }, byExactID, 100 * time.Millisecond},
		{"a run another request answered", &subscriptionRun{resuming: true, shown: bash, lines: map[string]callLine{"call": {uuid: "line"}}}, nil, noRunWaiting, 0},
		{"a run another request answered, its line not read yet", &subscriptionRun{resuming: true, shown: bash, lines: map[string]callLine{"call": {}}},
			func(_ *subscriptionBridge, run *subscriptionRun) { run.lines["call"] = callLine{uuid: "line"} }, noRunWaiting, 100 * time.Millisecond},
	} {
		t.Run(c.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				b := &subscriptionBridge{runs: map[string]*subscriptionRun{}, calls: map[string]*subscriptionRun{}}
				if c.run != nil {
					b.runs["run"] = c.run
				}
				if c.later != nil {
					time.AfterFunc(90*time.Millisecond, func() {
						b.mu.Lock()
						defer b.mu.Unlock()
						c.run.mu.Lock()
						defer c.run.mu.Unlock()
						c.later(b, c.run)
					})
				}
				began := time.Now()
				run, _, how := b.match(asked("call"))
				if how != c.how || time.Since(began) != c.took || (run != nil) != (c.how == byExactID) {
					t.Fatalf("%q after %v, want %q after %v", how, time.Since(began), c.how, c.took)
				}
			})
		})
	}
}
