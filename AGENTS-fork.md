# AGENTS-fork.md — AIGO Fork of Magpie

- **Fork repo (`origin`)**: `kargnas/aigo-magpie` (private)
- **Upstream repo (`upstream`)**: `https://github.com/yetone/magpie.git`
- **Operating branch**: `aigo` (default branch)
- **Sync target**: latest stable release tag (`draft == false && prerelease == false`) with published `ghcr.io/yetone/magpie:<ver>` image
- **Last synced upstream ref**: `v0.1.7309` (`9e4e7f165780e4883e8750df053c640e1d7c8681`)
- **Latest fork release tag**: `v0.1.7309-aigo.1`
- **Merge method**: history-preserving merge commit (`git merge --no-ff`, PR `method=merge`; never rebase/squash/force-push)
- **Push owner**: active AIGO maintainer session on this host (`kargnas`)

## Fork UI Rules

These rules apply to every screen this fork adds or changes.

- **A state that is fine is a green dot, never a word.** When a check passed (reachable, healthy, connected, online), draw a 7px `var(--green)` circle before its details and keep the word only in the element's `title`. Reuse `.proxy-ok` in `internal/gui/assets/app.css`. A failure keeps its words in `var(--red)`, because the reader needs the reason.
- **Show only the result of the current proxy test.** Start each check with a fresh connection. Clear success, failure and exit details before the request and when its view, choice or inputs change. Ignore late replies. Distinguish a failed check request from a proxy that failed a completed test.

## Active Patches

### P1 — Closed Account Scope List (`*/-`)
- **Purpose & retention**: AIGO issues one Magpie gateway key per member scope (`POST /v1/magpie/keys`) and requires deny-by-default semantics so providers added later are never opened automatically, and explicit model lists (e.g., routing groups) are never widened by listed accounts. Drop only if upstream adopts equivalent closed-list semantics.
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
- **Entrypoints & implementation**:
  - `internal/usage/feed.go` (`lockFeedFile`, `feedFileStamp`, `statFeedFile`, `feedFileSame`, skip no-op `feedRewrite` in `feedPrune`)
  - Test: `internal/usage/feed_multiprocess_test.go` (`TestFeedReloadsAcrossProcessesWithoutLosingRows`, `TestFeedLockSerializesAndFailsClosedWhenHeld`, `TestFeedReloadsWhenJournalDeletedByAnotherProcess`, `TestFeedPruneSkipsNoopRewriteAfterReload`)
- **Upstream issue (2026-12-23)**: `https://github.com/yetone/magpie/issues/11228` (PR creation on `yetone/magpie` is collaborator-only per `docs/contributors.md`).
- **Verify**:
  - `CGO_ENABLED=0 go test -tags nogui -count=1 -run '^TestFeed' ./internal/usage/` → `ok github.com/yetone/magpie/internal/usage`
  - `GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags nogui,grpcnotrace -o /dev/null .` → exit 0

### P5 — Issued Keys as a Map on the Gateway Page
- **Purpose & retention**: AIGO issues one gateway key per member under `aigo-issuer`, so the Gateway page listed as many keys as there are members among the few the admin made. The issued keys of a key are now a map below the list: a square for each key, the last used first, darker the later it was used, and crossed when it can't be used (it or its issuer is off, or its limit is spent). A square picked by a click, the arrow keys or the search is named in the line under the map, by the email in the name that AIGO gives it. The line only tells: an issued key is replaced by itself, so the page has no action for one. Connect's key picker offers no issued key. Drop once upstream groups or filters issued keys.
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

## Sync History

- **2026-12-22**: Initial fork on `v0.1.5757` (`9c612b18890787c85c2ab7b67b2df940fddb1604`), tag `v0.1.5757-aigo.1` (`ae2b6894963b369c8aa13289cb0268f094c0f347`).
- **2026-12-22**: Created dedicated operating branch `aigo` and merged `v0.1.7041` (`757c20deefb6a63d4462174c5f91a192145c65c5`), tag `v0.1.7041-aigo.1`. Resolved 3 conflicts (`internal/access/models.go` preserving non-widening for `ClosedList`, `internal/gui/assets/app.js` adapting to upstream `proxyRowParts` + `.proxy-at` via `{ after: saved }`, `internal/gui/assets/app.css`). All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Merged upstream `v0.1.7042` (`d6f224b544d2d48613c9e9dcd8c6a7697589e0ce`), tag `v0.1.7042-aigo.1`. Clean merge, no conflicts. P1/P2 patches retained. All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Fixed two saved-proxy GUI bugs on `v0.1.7042`, tag `v0.1.7042-aigo.2`: (1) added `.say` to `.saved-proxy > .who > .sub` in `internal/gui/assets/proxies.js` so proxy test results stay visible under upstream's `@media (hover: hover)` hint-clipping rule in `app.css`; (2) disambiguated `withSavedMode` with `"proxy: Saved"` in `internal/gui/assets/app.js` and `internal/gui/assets/i18n.js` so Korean shows `"저장되어 있는 것"` instead of `"저장했어요"` while keeping save-confirmation toasts as `"저장했어요"`. Drop each fix once upstream resolves it.
- **2026-12-24**: Merged upstream `v0.1.7309` (`9e4e7f165780e4883e8750df053c640e1d7c8681`), tag `v0.1.7309-aigo.1`. Clean merge, no conflicts. P1-P4 patches retained (`yetone/magpie#11228` still open). All P1-P4 tests and Linux arm64 `nogui` build passed.
