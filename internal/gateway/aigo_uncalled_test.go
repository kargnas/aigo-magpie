package gateway

import (
	"encoding/json"
	"testing"
	"testing/synctest"
	"time"
)

// Results that no run here can be waiting for, as after a restart, start a new run at once. Those of a call that a run
// told the client a moment ago and hasn't made yet are still waited for.
func TestAIGOResultsNoRunCalledForGoOnAtOnce(t *testing.T) {
	asked := func(id string) *Request {
		return &Request{Messages: []Message{
			{Role: "user", Parts: []Part{{Kind: Text, Text: "list the files"}}},
			{Role: "assistant", Parts: []Part{{Kind: ToolCall, CallID: id, Name: "Bash", Args: json.RawMessage(`{"command":"ls"}`)}}},
			{Role: "user", Parts: []Part{{Kind: ToolResult, CallID: id, Text: "a.txt"}}},
		}}
	}
	for _, c := range []struct {
		name string
		run  *subscriptionRun
		how  string
		took time.Duration
	}{
		{"no run", nil, noRunWaiting, 0},
		{"a run that told another call", &subscriptionRun{shown: []shownCall{{id: "other", name: "Bash", args: `{"command":"pwd"}`}}}, noRunWaiting, 0},
		{"a run whose call was answered", &subscriptionRun{resuming: true, shown: []shownCall{{id: "call", name: "Bash", args: `{"command":"ls"}`}}}, noRunWaiting, 0},
		{"a run that ended", &subscriptionRun{closed: true, shown: []shownCall{{id: "call", name: "Bash", args: `{"command":"ls"}`}}}, noRunWaiting, 0},
		{"a run about to call", &subscriptionRun{shown: []shownCall{{id: "call", name: "Bash", args: `{"command":"ls"}`}}}, byExactID, 100 * time.Millisecond},
	} {
		t.Run(c.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				b := &subscriptionBridge{runs: map[string]*subscriptionRun{}, calls: map[string]*subscriptionRun{}}
				if c.run != nil {
					b.runs["run"] = c.run
				}
				if c.how == byExactID {
					time.AfterFunc(90*time.Millisecond, func() {
						b.mu.Lock()
						defer b.mu.Unlock()
						b.calls["call"] = c.run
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
