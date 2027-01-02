# AGENTS-fork.md — AIGO Fork of Magpie

- **Fork repo (`origin`)**: `kargnas/aigo-magpie` (public)
- **Upstream repo (`upstream`)**: `https://github.com/yetone/magpie.git`
- **Operating branch**: `aigo` (default branch)
- **Sync target**: latest stable release tag (`draft == false && prerelease == false`) with published `ghcr.io/yetone/magpie:<ver>` image
- **Last synced upstream ref**: `v0.1.8237` (`dc8650dcc83cc2648e08d79fde2d3bd1e4b9ace5`)
- **Latest fork release tag**: `v0.1.8237-aigo.1`
- **Merge method**: history-preserving merge commit (`git merge --no-ff`, PR `method=merge`; never rebase/squash/force-push)
- **Push owner**: active AIGO maintainer session on this host (`kargnas`)

## Boundary: What Belongs in This Fork

**Every new patch, and every change to what a patch does, passes this section before its first line of code. When it fits no rule here, stop and ask the owner. Do not write the code first and the reason later.** An upstream sync that keeps what the patches do follows the header above instead. `(owner)` marks a choice of the owner. Only the owner changes it.

A request goes agent → AIGO → Magpie → provider. AIGO is the team gateway, and Magpie is the engine behind it.

### Who Owns What

- **Magpie owns** provider accounts and their sign-ins, routing groups, the choice of an account, the retries inside a group, the exchange with the provider, the processes it runs for that, the raw usage rows, and its own settings and screens.
- **AIGO owns** members, their keys and sign-in, what each member may use, all work that needs the member and the request body together, usage and cost by member, the call log, and the AIGO dashboard.
- **NEVER build AIGO's side inside Magpie.** Magpie's core knows a gateway key. It never learns of a member, a team, an organization or a role. Give Magpie the general form of the need, such as a label on an account or an id that the caller sends.
- **NEVER let one read the files or the database of the other.** They talk only through Magpie's HTTP APIs. The one exception is P2: its code in Magpie's page asks AIGO for the egress proxies (`/__aigo/egress-proxies`).

### Where a Feature Goes

**Help on a member's own computer never goes into this fork.** It goes to the separate plugin `kargnas/aigo-magpie-plugin`, which the member installs in their own Magpie. That plugin never holds a limit or a right, because the member controls it.

Everything else is about the team's Magpie, which AIGO builds from this fork. Go down this list and stop at the first line that can do the work. Go past a line only for a reason that the ledger entry of the patch names. "It is less work" is not a reason.

1. **AIGO**, when AIGO owns the thing. This fork does not change.
2. **Magpie's settings and management API as they are**, when Magpie owns the thing. This fork does not change.
3. **A plugin in the team's Magpie**, when a request may go on without the feature. This fork does not change. A hook or a routing strategy that fails leaves the request as it was ([limits and failures](docs/subsystems/gateway-middleware.md#constraints-and-failure-behavior)), so **NEVER** use a plugin for a limit, a right or a security boundary.
4. **A patch to this fork** (owner), only when Magpie owns the thing **and** its public interfaces (settings, plugins, the management API) cannot do it.

### What People Look at Goes to the AIGO Dashboard (owner)

For a thing that people look at, this list decides and not the one above. A list, a number, a state or a chart that is made for AIGO goes to the AIGO dashboard, also when Magpie holds the data. Go down this list in the same way:

1. **An API that Magpie has.** AIGO reads it, and the AIGO dashboard shows it.
2. **A new read-only API in Magpie.** When no API returns the data, the patch adds an API and no screen, and the AIGO dashboard shows the data. The API has a general name and changes nothing. It has the same access check as the Magpie route for the same kind of data. Its answer never contains a secret.
3. **A screen of Magpie**, a plugin's page included, only when the dashboard cannot do the work, for example because the reader is in the middle of a Magpie form.

### The AIGO Mark (owner)

**A feature that is added to Magpie for AIGO always says so on the screen.** A small AIGO logo stands at the setting of the feature. When the pointer rests on the logo, a text tells the reader openly:

- **Why it is there**: what AIGO needs that Magpie did not do.
- **What its logic does**: when it runs, what it reads, changes and sends, and what Magpie would do without it.

Rules of the mark:

- "Added for AIGO" or a patch number alone is not an explanation.
- A feature without a setting of its own has the logo at the setting or the list whose behavior it changes. A feature whose only setting is a key in `settings.json` has the logo on the Settings page, beside the settings that it belongs to.
- **A change that nobody can see on a screen needs the logo too.** Only two kinds of patch have none, and the ledger entry says which one it is: a repair of a fault that any Magpie has, and a read-only API that no Magpie screen uses.
- The logo takes keyboard focus, and a screen reader reads the same text. `infoTip` in `internal/gui/assets/plugins/routing/client.js` is the pattern: `title`, `aria-label` and `tabIndex`.
- The text goes through `t()` and has every language of [translating](docs/translating.md).
- A commit that changes the logic changes the text too. A text that no longer matches the code is a bug.
- One shared helper, `internal/gui/assets/aigomark.js`, draws every logo. The first patch that needs it adds it, with the small cut of the AIGO logo (the dashboard's favicon).

### The Shape of a Patch

- **One patch is one feature.** Its code, its tests and its `P<n>` entry below go into the same PR.
- **New code stands in a new file whose name starts with `aigo`.** An upstream file gets only the line that calls it. When upstream's own logic must change, as in P1 and P4, change as few lines as possible.
- **Write it in general terms, so that upstream could take it.** Remove the patch when upstream has the same. Post an issue, a PR or a comment upstream only when the owner names that one.
- **A lost patch fails the image build.** Name a Go test `TestAIGO…`. The name alone is not enough: AIGO's image build runs only the tests that AIGO's `magpie/Dockerfile` lists. A GUI test is `internal/gui/tests/aigo-….test.cjs`. The image build runs none of those, so a GUI patch also has a Go test that finds its code in the embedded assets.
- **A patch has a second half in the AIGO repository.** The AIGO change that pins the patch also adds its tests to `magpie/Dockerfile`, its entry to `magpie/AIGO-FORK.md` and its number to the check AC33 in `deploy/local/prove/inv-ops.mjs`.
- **AIGO checks each answer that it reads.** AIGO uses a new or changed answer only after it has a schema, a golden fixture and a live check for it.
- **A value to tune is a key in Magpie's `settings.json`.** **NEVER** add an environment variable.

### Gate

A patch PR is not ready until the `P<n>` entry has all of these lines. A missing line or an empty reason stops the merge.

- **Purpose & retention**: what AIGO needs, and when the patch is dropped.
- **Why the fork**: the setting, the API and the plugin point that were looked at, and why each cannot do it.
- **Why a Magpie screen**: why the AIGO dashboard cannot do it, or `no screen`.
- **AIGO mark**: where the logo and its text stand, or `none` and the reason.
- **Entrypoints & implementation**: the files and functions that change, and the tests.
- **Upstream search**: the issues and the PRs of `yetone/magpie` that were searched before the first line of code, or **Upstream issue** when the patch has one. When upstream has a fix that fits, take it with a sync or a cherry-pick and write none.
- **Verify**: the commands and the expected results.

P1 to P5 are older than this section. An entry that says `missing` still owes its AIGO mark. The next change to what a patch does brings that patch up to these rules. Moving its code in a sync is not such a change.

## Fork UI Rules

These rules apply to every screen this fork adds or changes.

- **A state that is fine is a green dot, never a word.** When a check passed (reachable, healthy, connected, online), draw a 7px `var(--green)` circle before its details and keep the word only in the element's `title`. Reuse `.proxy-ok` in `internal/gui/assets/app.css`. A failure keeps its words in `var(--red)`, because the reader needs the reason.
- **Show only the result of the current proxy test.** Start each check with a fresh connection. Clear success, failure and exit details before the request and when its view, choice or inputs change. Ignore late replies. Distinguish a failed check request from a proxy that failed a completed test.

## Active Patches

### P1 — Closed Account Scope List (`*/-`)
- **Purpose & retention**: AIGO issues one Magpie gateway key per member scope (`POST /v1/magpie/keys`) and requires deny-by-default semantics so providers added later are never opened automatically, and explicit model lists (e.g., routing groups) are never widened by listed accounts. Drop only if upstream adopts equivalent closed-list semantics.
- **Why the fork**: an account list holds a key only for the providers that it names (`AllowsAccount`), and no setting and no management route closes the others. A plugin cannot hold a right, because its hooks fail open.
- **Why a Magpie screen**: no screen.
- **AIGO mark**: missing. It belongs at the heading of the map of issued keys (P5), because AIGO puts `*/-` only on the keys that it issues. One logo there explains P1 and P5.
- **Entrypoints & implementation**:
  - `internal/access/accounts.go` (`ClosedList = "*/-"`, `CleanAccounts`, `AllowsAccount`)
  - `internal/access/models.go` (`HeldModels`: skips `ClosedList`, and returns explicit `models` unchanged when `ClosedList` is present)
  - `internal/access/issue.go` (`foldAccounts`: strict intersection when either issuer or child holds `ClosedList`)
  - Tests: `internal/access/aigo_closed_list_test.go`, `internal/gateway/aigo_scope_test.go`
- **Upstream search (2026-12-22)**: `gh search issues '*/-' --repo yetone/magpie` (0), `gh search prs '*/-' --repo yetone/magpie` (0), `gh search issues 'closed account list deny unnamed provider' --repo yetone/magpie` (0), `gh search prs 'closed account list deny unnamed provider' --repo yetone/magpie` (0).
- **Verify**:
  - `CGO_ENABLED=0 go test -tags nogui -count=1 ./internal/access/...` → `ok github.com/yetone/magpie/internal/access`
  - `CGO_ENABLED=0 go test -tags nogui -count=1 -run '^(TestAIGOClosedScope|TestGatewayKeyAccounts.*|TestGatewayKeyKeptOut.*|TestGatewayKeyAccountGroups.*|TestGroupAccounts.*|TestGroupMemberAccount.*|TestGroupBoundToKeys.*|TestGroupKeys.*|TestIssuedKey.*|TestKeysEndpointWhoMayIssue|TestAgentAccounts.*|TestRemoteHold.*|TestHeldKeyToldNoAccounts|TestAccountsList.*)$' ./internal/gateway/` → `ok github.com/yetone/magpie/internal/gateway`

### P2 — AIGO Egress Proxy Picker in Magpie GUI
- **Purpose & retention**: When Magpie's GUI runs behind AIGO's GUI listener, admins can pick AIGO-discovered host egress proxies (`GET /__aigo/egress-proxies`, `POST /__aigo/egress-proxies/scan`) beside every custom proxy input and one-click import healthy proxies into Settings › Network › Saved proxies. Silent no-op when Magpie runs standalone (404) or `egressProxies` is unset. Keep as minimal 1-line lazy imports.
- **Why the fork**: the management API has no route for saved proxies, and no setting and no plugin adds a choice to a proxy field.
- **Why a Magpie screen**: the admin picks the proxy in the middle of Magpie's own sign-in, account and saved-proxy forms.
- **AIGO mark**: missing. The two buttons say `AIGO` and what a click does, without the logo, the reason and the logic.
- **Entrypoints & implementation**:
  - `internal/gui/assets/aigoproxies.js` (`window.aigoProxyAttach` and `window.aigoProxyImportBtn` scan on demand and identify saved endpoints in the configured range for tests)
  - `internal/gui/assets/app.js` (`proxyRowParts` covers both `proxyPicker` and `proxyLine` via `{ after: saved }`, plus `proxyRow`, and `withSavedMode` uses disambiguated `"proxy: Saved"` label)
  - `internal/gui/assets/i18n.js` (`"proxy: Saved"` key so Korean renders `"프리셋"` on proxy mode buttons without altering the `"Saved": "저장했어요"` save toast)
  - `internal/gui/assets/signsheets.js` (`signInProxyForm`)
  - `internal/gui/assets/proxies.js` (`renderSavedProxies` import button + `.sub.say` so saved-proxy test results stay visible on desktop hover layouts, `proxyFormRow`)
  - `internal/gui/assets/app.css` (`.aigo-proxy-pick`, `.aigo-proxy-pick.off`, `.aigo-proxy-pick.gone`)
  - Test: `internal/gui/aigo_proxies_embed_test.go`
- **Upstream search (2026-12-22)**: `gh search issues 'egress proxy picker' --repo yetone/magpie` (0), `gh search prs 'egress proxy picker' --repo yetone/magpie` (0).
- **Verify**:
  - `for f in aigoproxies.js app.js signsheets.js proxies.js; do node --check "internal/gui/assets/$f"; done` → exit 0
  - `go test -count=1 -run TestAIGOProxiesAssetEmbedded ./internal/gui` → `ok github.com/yetone/magpie/internal/gui`
  - `GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags nogui,grpcnotrace -o /dev/null .` → exit 0

### P3 — Proxy Check Line: Exit Address and Green Dot
- **Purpose & retention**: AIGO pins each account to one of several egress proxies, so an admin must see which public address a proxy leaves from. A passed check reads `<latency> · <exit IP> · <region>` after a green dot instead of the word "Reachable" (Fork UI Rules); a failed check reads as upstream wrote it. Drop the exit-address part once upstream puts `ip` in the line. Keep the dot while the rule stands.
- **Why the fork**: Magpie's page draws the line of a check. No setting and no plugin changes it, and the management API has no route for a proxy check.
- **Why a Magpie screen**: the admin runs the check in Magpie's own proxy forms and reads the answer there.
- **AIGO mark**: missing. It belongs at the saved proxies in Settings › Network.
- **Entrypoints & implementation**:
  - `internal/gui/assets/proxies.js` (`bindProxyTest` owns one result per visible control, `proxyCheckNode` renders it, and `renderSavedProxies` schedules checks for visible AIGO rows)
  - `internal/gui/assets/signsheets.js` (`signTestBtn` uses `bindProxyTest` and `proxyCheckNode`)
  - `internal/gui/assets/app.css` (`.proxy-ok::before`)
  - `internal/gui/proxies.go`, `internal/gui/proxycheck.go` (each test uses `netproxy.Fresh`, a unique trace URL and a request-only result)
  - Tests: `internal/gui/tests/aigo-proxy-check.test.cjs`, `internal/gui/aigo_proxies_embed_test.go`, `internal/gui/aigo_proxy_fresh_test.go`
- **Upstream search (2026-12-22)**: `gh search issues 'proxy test exit IP' --repo yetone/magpie` (0), `gh search prs 'proxy test exit IP' --repo yetone/magpie` (0), `gh search issues 'saved proxy reachable green dot' --repo yetone/magpie` (0), `gh search prs 'saved proxy reachable green dot' --repo yetone/magpie` (0), `gh search issues 'proxy saved preset' --repo yetone/magpie` (0), `gh search prs 'proxy saved preset' --repo yetone/magpie` (0).
- **Verify**:
  - `NODE_PATH=<node_modules that holds playwright> node internal/gui/tests/aigo-proxy-check.test.cjs`
  - `go test -count=1 -run TestAIGOProxiesAssetEmbedded ./internal/gui` → `ok github.com/yetone/magpie/internal/gui`

### P4 — Cross-Process Lock and Reload for `usage-feed.jsonl`
- **Purpose & retention**: During zero-downtime blue/green Magpie switches sharing `/config`, two processes can briefly overlap. Without cross-process locking and reload-on-change, `usage-feed.jsonl` suffers silent row drops and cursor divergence. Drop once upstream merges `yetone/magpie#11228` (`https://github.com/yetone/magpie/issues/11228`, branch `kargnas/magpie-fork:fix/usage-feed-filelock`).
- **Why the fork**: only the code that writes the file can lock it. No setting, management route or plugin reaches that write.
- **Why a Magpie screen**: no screen.
- **AIGO mark**: none. It repairs a fault of any two Magpies that share a config folder.
- **Entrypoints & implementation**:
  - `internal/usage/feed.go` (`lockFeedFile`, `feedFileStamp`, `statFeedFile`, `feedFileSame`, skip no-op `feedRewrite` in `feedPrune`)
  - Test: `internal/usage/feed_multiprocess_test.go` (`TestFeedReloadsAcrossProcessesWithoutLosingRows`, `TestFeedLockSerializesAndFailsClosedWhenHeld`, `TestFeedReloadsWhenJournalDeletedByAnotherProcess`, `TestFeedPruneSkipsNoopRewriteAfterReload`)
- **Upstream issue (2026-12-23)**: `https://github.com/yetone/magpie/issues/11228` (PR creation on `yetone/magpie` is collaborator-only per `docs/contributors.md`).
- **Verify**:
  - `CGO_ENABLED=0 go test -tags nogui -count=1 -run '^TestFeed' ./internal/usage/` → `ok github.com/yetone/magpie/internal/usage`
  - `GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags nogui,grpcnotrace -o /dev/null .` → exit 0

### P5 — Issued Keys as a Map on the Gateway Page
- **Purpose & retention**: AIGO issues one gateway key per member under `aigo-issuer`, so the Gateway page listed as many keys as there are members among the few the admin made. The issued keys of a key are now a map below the list: a square for each key, the last used first, darker the later it was used, and crossed when it can't be used (it or its issuer is off, or its limit is spent). A square picked by a click, the arrow keys or the search is named in the line under the map, by the email in the name that AIGO gives it. The line only tells: an issued key is replaced by itself, so the page has no action for one. Connect's key picker offers no issued key. Drop once upstream groups or filters issued keys.
- **Why the fork**: Magpie has no setting that groups, filters or hides issued keys. The management API lists them (`GET /v1/magpie/admin/gateway-keys`) but changes no screen, and no plugin changes the list of the Gateway page.
- **Why a Magpie screen** (owner): the AIGO dashboard could draw the map from that API. The owner chose the Gateway page on 2026-12-25, before the rule about the dashboard, so the map stays there.
- **AIGO mark**: missing. It belongs at the heading of the map, together with P1.
- **Entrypoints & implementation**:
  - `internal/gui/assets/plugins/gateway/keys.js` (`issuedMaps`, `issuedMapNew`, `issuedWho`, `issuedLook`, `issuedSaid`, called from `renderGatewayKeys`, which leaves a map in the page over a redraw; `gatewayKeysArrange` sends the place in the whole order, since the list leaves the issued keys out)
  - `internal/gui/assets/plugins/gateway/client.js` (`renderConnect` leaves out keys with an `issuer`)
  - `internal/budget/budget.go` (`Spending.Last`, the time of a key's latest call, from the pass over the ledger that counts its spending)
  - `internal/gui/assets/app.css` (`.gw-issued`, `.gw-map*`, `.gw-sq`), `internal/gui/assets/i18n.js` (the heading, the hint and the four looks)
  - Tests: `internal/gui/tests/aigo-issued-keys.test.cjs`, `internal/gui/aigo_issued_keys_embed_test.go`, `internal/budget/aigo_last_used_test.go`
- **Upstream search (2026-12-25)**: `gh search issues` and `gh search prs` in `yetone/magpie` for `issued keys list fold`, `issued key gateway page`, `gateway keys search` and `collapse gateway keys` (0 each).
- **Verify**:
  - `NODE_PATH=<node_modules that holds playwright> node --test internal/gui/tests/aigo-issued-keys.test.cjs`
  - `go test -tags nogui -count=1 -run TestAIGOIssuedKeysMapEmbedded ./internal/gui` → `ok github.com/yetone/magpie/internal/gui`
  - `go test -tags nogui -count=1 -run TestAIGOKeyLastUsed ./internal/budget` → `ok github.com/yetone/magpie/internal/budget`

### P7 — A Claude Code Run's Turn Goes as Soon as It Can
- **Purpose & retention**: Magpie waited fixed times on each turn that a Claude Code run answers, about 0.65s on a new conversation and 0.2s on each later turn, and a long task pays the second one on every turn. The first message now goes once Claude Code has shown that it can use the tools, Enter goes right behind the words, and a reply is passed on as it is written. Conversations that start together went one after another, so the fifth waited for four starts; where starts are quick, up to four now go at once. Tool results that no run can be waiting for, as after a restart, start a new run at once instead of half a second later. Drop when upstream has no fixed waits left there ([yetone/magpie#10480](https://github.com/yetone/magpie/issues/10480)).
- **Why the fork**: the waits are in the helper that types into Claude Code and in the gateway that starts it. No setting, management route or plugin reaches them.
- **Why a Magpie screen**: no screen.
- **AIGO mark**: none. It repairs a delay that any Magpie has.
- **Entrypoints & implementation**:
  - `internal/tuitools/aigo_taken.go` (`takeUp`, told of the client, its lists and its answers by `RunMCP` in `internal/tuitools/mcp.go`)
  - `internal/claudetui/aigo_enter.go` (`enterBehind`, called from `typeText`; `sent`, asked in `send` and `shown`)
  - `internal/claudetui/aigo_wrote.go` (`wrote`, whose ticks wake `tail`)
  - `internal/claudetui/tui.go` (`ready` waits `inputSettle` only for a run with no tool server; `send` takes the Enter that `typeText` typed as its first)
  - `internal/gateway/aigo_starts.go` (`startTurns`, which `tuiStartTurn` in `internal/gateway/claude_subscription.go` asks)
  - `internal/gateway/aigo_results.go` (`waitHelps`, which `match` in `internal/gateway/claude_subscription.go` asks before it waits)
  - Tests: `internal/tuitools/aigo_taken_test.go`, `internal/claudetui/aigo_waits_test.go`, `internal/gateway/aigo_starts_test.go`, `internal/gateway/aigo_results_test.go`
- **Upstream search (2026-12-30)**: `gh search issues` and `gh search prs` in `yetone/magpie` for `first token claude tui wait`, `tools listed 300ms prompt`, `Enter paste wait claude interactive`, `claude-tui-helper latency`, `tools/list_changed first message`, `time to first token subscription`, `interactive start takes its turn parallel subagents` and `claude waits for another interactive start` (0 each). Issue #10480 reports the delay and is open with no fix.
- **Verify**:
  - `CGO_ENABLED=0 go test -tags nogui -count=1 -run '^TestAIGO' ./internal/claudetui/ ./internal/tuitools/` → `ok` for both
  - `CGO_ENABLED=0 go test -tags nogui -count=1 -run '^(TestAIGOQuickStartsGoTogether|TestAIGOStartGivenUpLeavesTheLine|TestAIGOOnlyAStartThatCameUpIsQuick|TestAIGOResultsWaitOnlyWhereItHelps|TestClaudeTUIStartsTakeTurns)$' ./internal/gateway/` → `ok github.com/yetone/magpie/internal/gateway`
  - `GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags nogui,grpcnotrace -o /dev/null .` → exit 0

### P8 — No Fast Mode Billed Beyond the Plan
- **Purpose & retention**: from upstream `v0.1.7309` a Claude account's models have Claude Code's fast mode, which is billed as extra usage and never to the plan. AIGO needs that no request costs extra by what it asks for. The mode is not offered in any list, and a request that asks for it, in any API's words or through a pick or a group saved before, is answered at the usual speed with no error. A provider with an API key keeps its fast mode. Drop when AIGO decides to pay for the mode, or when upstream has a setting for the mode alone.
- **Why the fork**: AIGO cannot do it, because only Magpie knows whether an account that has the mode serves a request, and AIGO relays the same field for models whose fast mode it wants. The setting `Spend extra usage` also stops an account that has used up its plan, which AIGO doesn't want to change. A plugin cannot hold a limit, because its hooks fail open.
- **Why a Magpie screen**: no new screen.
- **AIGO mark**: beside `Spend extra usage` in the Claude provider's editor, the setting whose fast mode part no longer applies.
- **Entrypoints & implementation**:
  - `internal/provider/aigo_fast.go` (`accountFast`, off; `AccountFastForTest` turns it on for upstream's tests of the mode)
  - `internal/provider/groupfast.go` (`FastExtra` asks `accountFast`, and `listedFast` asks `FastExtra`)
  - `internal/gateway/claude_subscription.go` (`claudeRunsFast` asks `FastExtra`)
  - `internal/gui/assets/aigomark.js` (`aigoMark`), called from `egressRows` in `internal/gui/assets/egress.js`; `internal/gui/assets/app.css` (`.aigo-mark`); `internal/gui/assets/i18n.js` (its text)
  - Tests: `internal/gateway/aigo_claude_fast_test.go`, `internal/gui/aigo_mark_embed_test.go`, `internal/gui/tests/aigo-mark.test.cjs`
- **Upstream search (2026-12-30)**: `gh search issues` and `gh search prs` in `yetone/magpie` for `fast mode subscription extra usage`, `disable fast mode Claude` and `service_tier fast account` (0 each).
- **Verify**:
  - `CGO_ENABLED=0 go test -tags nogui -count=1 -run '^(TestAIGOClaudeAccountNeverRunsFast|TestClaudeRunGoesFast|TestClaudeRunFastOnlyWhereItCan|TestClaudeTUIRunGoesFast|TestClaudeFastPick)$' ./internal/gateway/` → `ok github.com/yetone/magpie/internal/gateway`
  - `go test -tags nogui -count=1 -run TestAIGOFastMarkEmbedded ./internal/gui` → `ok github.com/yetone/magpie/internal/gui`
  - `NODE_PATH=<node_modules that holds playwright> node --test internal/gui/tests/aigo-mark.test.cjs`

## Sync History

- **2026-12-22**: Initial fork on `v0.1.5757` (`9c612b18890787c85c2ab7b67b2df940fddb1604`), tag `v0.1.5757-aigo.1` (`ae2b6894963b369c8aa13289cb0268f094c0f347`).
- **2026-12-22**: Created dedicated operating branch `aigo` and merged `v0.1.7041` (`757c20deefb6a63d4462174c5f91a192145c65c5`), tag `v0.1.7041-aigo.1`. Resolved 3 conflicts (`internal/access/models.go` preserving non-widening for `ClosedList`, `internal/gui/assets/app.js` adapting to upstream `proxyRowParts` + `.proxy-at` via `{ after: saved }`, `internal/gui/assets/app.css`). All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Merged upstream `v0.1.7042` (`d6f224b544d2d48613c9e9dcd8c6a7697589e0ce`), tag `v0.1.7042-aigo.1`. Clean merge, no conflicts. P1/P2 patches retained. All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Fixed two saved-proxy GUI bugs on `v0.1.7042`, tag `v0.1.7042-aigo.2`: (1) added `.say` to `.saved-proxy > .who > .sub` in `internal/gui/assets/proxies.js` so proxy test results stay visible under upstream's `@media (hover: hover)` hint-clipping rule in `app.css`; (2) disambiguated `withSavedMode` with `"proxy: Saved"` in `internal/gui/assets/app.js` and `internal/gui/assets/i18n.js` so Korean shows `"저장되어 있는 것"` instead of `"저장했어요"` while keeping save-confirmation toasts as `"저장했어요"`. Drop each fix once upstream resolves it.
- **2026-12-24**: Merged upstream `v0.1.7309` (`9e4e7f165780e4883e8750df053c640e1d7c8681`), tag `v0.1.7309-aigo.1`. Clean merge, no conflicts. P1-P4 patches retained (`yetone/magpie#11228` still open). All P1-P4 tests and Linux arm64 `nogui` build passed.
- **2026-12-29**: Merged upstream `v0.1.7938` (`2a446695595e15744bec7518f98a5e636ac475b2`), tag `v0.1.7938-aigo.1`. Resolved 1 conflict (`internal/gui/assets/plugins/gateway/keys.js`, keeping the P5 issued-key map across redraws). Adjusted P2/P3 in `internal/gui/assets/app.js` so the fork stays within upstream's lowered core script budget. P1-P5 patches retained. All P1-P5 verification and Linux arm64 `nogui` build passed.
- **2026-12-30**: Merged upstream `v0.1.8055` (`3e7387bcb0b96ce19a7586787f41aa8277a8d5fb`), tag `v0.1.8055-aigo.1`. Resolved 1 conflict (`internal/gui/assets/plugins/gateway/keys.js`: upstream's key icons, drawn on the rows that P5 leaves in the list). P1-P5 patches retained. Added a test that a fast mode costing extra never starts unasked (P8 replaced it).
- **2026-12-30**: Added P7 on `v0.1.8055`, tag `v0.1.8055-aigo.2`: a Claude Code run's turn goes as soon as it can, and quick starts go together. No request without tools in 144 new conversations under a slow tool server, busy CPUs and parallel starts, where the same code without the check lost them in 47 of 72.
- **2026-12-30**: Added P8 on `v0.1.8055`, tag `v0.1.8055-aigo.3`: a Claude account neither offers nor runs the fast mode that is billed beyond the plan.
- **2026-12-31**: Merged upstream `v0.1.8094` (`4c2d795e3eb3c2e76654a008714441f10fb876e8`), tag `v0.1.8094-aigo.1`. Clean merge, no conflicts. P1-P5, P7 and P8 patches retained. All P1-P5, P7 and P8 verification and Linux arm64 `nogui` build passed.
- **2027-01-02**: Merged upstream `v0.1.8237` (`dc8650dcc83cc2648e08d79fde2d3bd1e4b9ace5`), tag `v0.1.8237-aigo.1`. Resolved 2 conflicts (`internal/access/models.go`, keeping P1 ClosedList non-widening beside upstream's routing-group rule; `internal/gui/assets/plugins/gateway/keys.js`, keeping the P5 issued-key map when upstream skips an unchanged redraw, and saving a moved key at its place in the whole order). P1-P5, P7 and P8 patches retained. All P1-P5, P7 and P8 verification and Linux arm64 `nogui` build passed.
