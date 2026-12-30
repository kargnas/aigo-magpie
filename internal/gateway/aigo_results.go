package gateway

import (
	"maps"
	"slices"
)

// waitHelps reports whether tool results that found no run may yet find what they are waited for: the run that told
// the client their calls and is about to make them, or, where another request brought them first, the session line of
// the calls, which a branch with the conversation's cache starts from. With neither, as after a restart, the results
// waited half a second for nothing before a new run was started for them.
func (b *subscriptionBridge) waitHelps(calls, results []Part) bool {
	b.mu.Lock()
	runs := slices.Collect(maps.Values(b.runs))
	b.mu.Unlock()
	return slices.ContainsFunc(runs, func(run *subscriptionRun) bool {
		run.mu.Lock()
		defer run.mu.Unlock()
		if run.closed {
			return false
		}
		if slices.ContainsFunc(results, func(p Part) bool { l, made := run.lines[p.CallID]; return made && l.uuid == "" }) {
			return true
		}
		if run.resuming || len(run.shown) == 0 {
			return false
		}
		return slices.ContainsFunc(run.shown, func(c shownCall) bool {
			return slices.ContainsFunc(results, func(p Part) bool { return p.CallID == c.id })
		}) || slices.EqualFunc(run.shown, calls, func(c shownCall, p Part) bool {
			return c.name == p.Name && sameArgs(c.args, argsOf(p))
		})
	})
}
