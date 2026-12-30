package gateway

import (
	"maps"
	"slices"
)

// mayStillCall reports whether a run told a client the calls that results are for and may be about to make them, so
// that waiting for it can help. With no such run, as after a restart, the results waited half a second for nothing
// before a new run was started for them.
func (b *subscriptionBridge) mayStillCall(calls, results []Part) bool {
	b.mu.Lock()
	runs := slices.Collect(maps.Values(b.runs))
	b.mu.Unlock()
	return slices.ContainsFunc(runs, func(run *subscriptionRun) bool {
		run.mu.Lock()
		shown, answered := slices.Clone(run.shown), run.closed || run.resuming
		run.mu.Unlock()
		if answered || len(shown) == 0 {
			return false
		}
		byID := slices.ContainsFunc(results, func(p Part) bool {
			return slices.ContainsFunc(shown, func(c shownCall) bool { return c.id == p.CallID })
		})
		return byID || slices.EqualFunc(shown, calls, func(c shownCall, p Part) bool {
			return c.name == p.Name && sameArgs(c.args, argsOf(p))
		})
	})
}
