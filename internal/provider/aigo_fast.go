package provider

import "sync/atomic"

// accountFast says whether a Claude account's models have Claude Code's fast
// mode, which is billed as extra usage and never to the plan (FastExtra). It
// is off here, so that no request costs extra by what it asks for: the mode
// is not offered, and a request that asks for it is answered at the usual
// speed.
var accountFast atomic.Bool

// AccountFastForTest turns the mode on for the tests of how it runs; the func
// it returns puts it back.
func AccountFastForTest() (restore func()) {
	old := accountFast.Swap(true)
	return func() { accountFast.Store(old) }
}
