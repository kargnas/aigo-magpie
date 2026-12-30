package tuitools

import (
	"bufio"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// claudeClient is Claude Code on the other end of RunMCP: it lists the tools, and what the server asks of it comes on
// asked. listed is the file that lets the first message go.
type claudeClient struct {
	t      *testing.T
	in     *os.File
	asked  chan map[string]any
	listed string
}

func startClaudeClient(t *testing.T) *claudeClient {
	t.Helper()
	dir := t.TempDir()
	tools := filepath.Join(dir, "tools.json")
	if err := os.WriteFile(tools, []byte(`[{"name":"read","inputSchema":{"type":"object"}}]`), 0o600); err != nil {
		t.Fatal(err)
	}
	inR, inW, _ := os.Pipe()
	outR, outW, _ := os.Pipe()
	oldIn, oldOut := os.Stdin, os.Stdout
	os.Stdin, os.Stdout = inR, outW
	c := &claudeClient{t: t, in: inW, asked: make(chan map[string]any, 100), listed: filepath.Join(dir, "listed")}
	ended := make(chan struct{})
	go func() { defer close(ended); _ = RunMCP([]string{"http://127.0.0.1:9/x", tools, c.listed}) }()
	read := make(chan struct{})
	go func() {
		defer close(read)
		for sc := bufio.NewScanner(outR); sc.Scan(); {
			var m map[string]any
			_ = json.Unmarshal(sc.Bytes(), &m)
			c.asked <- m
		}
	}()
	t.Cleanup(func() {
		inW.Close()
		<-ended
		outW.Close()
		<-read
		os.Stdin, os.Stdout = oldIn, oldOut
	})
	c.say(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"clientInfo":{"name":"claude-code","version":"2.1.337"}}}`)
	c.next("the answer to initialize", func(m map[string]any) bool { return m["id"] == float64(1) })
	c.list(2)
	return c
}

func (c *claudeClient) say(line string) { _, _ = c.in.WriteString(line + "\n") }

func (c *claudeClient) next(what string, is func(map[string]any) bool) map[string]any {
	c.t.Helper()
	for by := time.After(10 * time.Second); ; {
		select {
		case m := <-c.asked:
			if is(m) {
				return m
			}
		case <-by:
			c.t.Fatalf("no %s", what)
		}
	}
}

func (c *claudeClient) list(id int) {
	c.t.Helper()
	b, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": id, "method": "tools/list"})
	c.say(string(b))
	c.next("tools", func(m map[string]any) bool { return m["id"] == float64(id) && m["result"] != nil })
}

func (c *claudeClient) pong(ping map[string]any) {
	b, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": ping["id"], "result": map[string]any{}})
	c.say(string(b))
}

func isPing(m map[string]any) bool { return m["method"] == "ping" }
func isChanged(m map[string]any) bool {
	return m["method"] == "notifications/tools/list_changed"
}

func (c *claudeClient) mayGo() bool { _, err := os.Stat(c.listed); return err == nil }

// Claude Code can use a server's tools only a moment after it has read the list, and says nothing when it can. The
// first message goes once it has shown so: it read the list again, and then answered a ping. Let go as the first list
// was answered, 6 of 10 first messages reached the model without the agent's tools.
func TestAIGOFirstMessageWaitsForToolsTaken(t *testing.T) {
	was := askAgain
	askAgain = time.Minute // it is asked once: no ping but the two is on its way
	t.Cleanup(func() { askAgain = was })
	c := startClaudeClient(t)
	c.pong(c.next("ping", isPing))
	c.next("word that the tools changed", isChanged)
	if c.mayGo() {
		t.Fatal("the message may go before Claude Code read the list again")
	}
	again := time.Now()
	c.list(3)
	last := c.next("ping after the list was read again", isPing)
	if after, batch := time.Since(again), 16*time.Millisecond; after <= batch {
		t.Fatalf("the ping came %v after the list was read again: Claude Code's batch runs %v after it, so the answer doesn't show that it ran", after, batch)
	}
	if c.mayGo() {
		t.Fatal("the message may go before Claude Code answered the ping")
	}
	c.pong(last)
	for by := time.Now().Add(10 * time.Second); !c.mayGo(); time.Sleep(time.Millisecond) {
		if time.Now().After(by) {
			t.Fatal("the message never goes")
		}
	}
}

// A Claude Code that does neither is waited for no longer than takeUpMost.
func TestAIGOFirstMessageGoesWithoutAnAnswer(t *testing.T) {
	was := takeUpMost
	takeUpMost = 50 * time.Millisecond
	t.Cleanup(func() { takeUpMost = was })
	c := startClaudeClient(t)
	for by := time.Now().Add(10 * time.Second); !c.mayGo(); time.Sleep(time.Millisecond) {
		if time.Now().After(by) {
			t.Fatal("the message never goes")
		}
	}
}
