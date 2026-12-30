package claudetui

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

// AIGO_WAITS makes the named waits of the shim a test runs a minute long, longer than the test waits for an answer: one
// that comes didn't need them.
func init() {
	if os.Getenv("MAGPIE_TUI_TEST") != "shim" {
		return
	}
	for name := range strings.SplitSeq(os.Getenv("AIGO_WAITS"), ",") {
		if wait, ok := map[string]*time.Duration{"input": &inputSettle, "enter": &enterSettle, "sent": &sentWait, "look": &tailLook}[name]; ok {
			*wait = time.Minute
		}
	}
}

// Once Claude Code can use the tools, the first message goes: there is no more to wait for. It went 300ms later,
// whatever Claude Code had done by then.
func TestAIGOFirstMessageGoesOnceToolsAreTaken(t *testing.T) {
	cfg, _ := json.Marshal(map[string]any{"mcpServers": map[string]any{
		MCPServer: map[string]any{"command": "magpie", "args": []string{MCPCommand, "callback", "tools.json", filepath.Join(t.TempDir(), "listed")}},
	}})
	args := slices.Clone(pArgs)
	args[slices.Index(args, "--mcp-config")+1] = string(cfg)
	out := runShim(t, []string{"FAKE_MCP_DELAY=50ms", "AIGO_WAITS=input"}, append([]string{fakePath(t)}, args...), []string{"hello"}, 3)
	if said := fmt.Sprint(out[1]["message"]); !strings.Contains(said, "echo: hello") || strings.Contains(said, "without magpie's tools") {
		t.Fatalf("the first turn said %s", said)
	}
}

// Enter goes right behind a message's words, and not once the prompt has shown them for a while, which held every turn
// 150ms and more.
func TestAIGOEnterGoesBehindTheWords(t *testing.T) {
	for name, msg := range map[string]string{
		"short":  "hello",
		"lines":  strings.Repeat("여러 줄로 붙여 넣은 글\n", 40) + "마지막 줄",
		"korean": strings.Repeat("띄어쓰기없이길게이어지는한국어문장", 40),
	} {
		t.Run(name, func(t *testing.T) {
			out := runShim(t, []string{"AIGO_WAITS=enter,sent"}, append([]string{fakePath(t)}, pArgs...), []string{msg}, 3)
			if said, _ := json.Marshal(out[1]["message"]); out[2]["is_error"] != false || !strings.Contains(string(said), msg[strings.LastIndexByte(msg, '\n')+1:]) {
				t.Fatalf("answered %s", said)
			}
		})
	}
}

// What Claude Code writes is read as it is written, and not at the next look, which came up to 50ms later for every
// reply.
func TestAIGOReplyIsReadAsItIsWritten(t *testing.T) {
	out := runShim(t, []string{"FAKE_TAP=1", "AIGO_WAITS=look"}, append([]string{fakePath(t)}, pArgs...), []string{"one", "two"}, 19)
	if last := out[len(out)-1]; last["type"] != "result" || last["is_error"] != false {
		t.Fatalf("the second turn ended %v", last)
	}
	if said, _ := json.Marshal(out[10:]); !strings.Contains(string(said), "two") {
		t.Fatalf("the second turn said %s", said)
	}
}
