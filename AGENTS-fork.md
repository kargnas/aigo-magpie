# AGENTS-fork.md — AIGO Fork of Magpie

- **Fork repo (`origin`)**: `kargnas/aigo-magpie` (private)
- **Upstream repo (`upstream`)**: `https://github.com/yetone/magpie.git`
- **Operating branch**: `aigo` (default branch)
- **Sync target**: latest stable release tag (`draft == false && prerelease == false`) with published `ghcr.io/yetone/magpie:<ver>` image
- **Last synced upstream ref**: `v0.1.7042` (`d6f224b544d2d48613c9e9dcd8c6a7697589e0ce`)
- **Latest fork release tag**: `v0.1.7042-aigo.4`
- **Merge method**: history-preserving merge commit (`git merge --no-ff`, PR `method=merge`; never rebase/squash/force-push)
- **Push owner**: active AIGO maintainer session on this host (`kargnas`)

## Fork UI Rules

These rules apply to every screen this fork adds or changes.

- **A state that is fine is a green dot, never a word.** When a check passed (reachable, healthy, connected, online), draw a 7px `var(--green)` circle before its details and keep the word only in the element's `title`. Reuse `.proxy-ok` in `internal/gui/assets/app.css`. A failure keeps its words in `var(--red)`, because the reader needs the reason.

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
  - `internal/gui/assets/aigoproxies.js` (`window.aigoProxyAttach`, `window.aigoProxyImportBtn`, `window.aigoProxySyncSaved` — auto-retests saved AIGO egress proxies when Magpie's cached check is missing, older than AIGO's latest health scan, or disagrees on exit IP / health)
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
  - `internal/gui/assets/proxies.js` (`proxyCheckLine(out, said)` and `proxyCheckNode`, drawn by `renderSavedProxies` for saved-proxy rows and by `say` in `proxyPickTest` for the provider editor's hint and an account's or key's proxy line)
  - `internal/gui/assets/signsheets.js` (`signTestLine` draws `window.proxyCheckNode`)
  - `internal/gui/assets/app.css` (`.proxy-ok::before`)
  - `internal/gui/proxies.go`, `internal/gui/proxycheck.go` (wrap every proxy test — `testProxy`, `checkProxy`, `traceChoice`, `reachHost` — with `netproxy.Fresh` so pooled keep-alive connections can never return a stale exit IP or hide a dead tunnel, and expire cached `proxyTests` after `proxyTestTTL` = 5m so stale results never show as live)
  - Tests: `internal/gui/tests/aigo-proxy-check.test.cjs`, `internal/gui/aigo_proxies_embed_test.go`, `internal/gui/aigo_proxy_fresh_test.go`
- **Upstream tests left as upstream wrote them**: `saved-proxies`, `account-proxy-test`, `provider-proxy-custom-test`, `provider-proxy-pick-test`, `saved-ssh-proxy` and `signin-proxy-first` under `internal/gui/tests/` still expect `Reachable, {ms} ms`. Since P2 they also fail earlier in this fork, because their mock servers answer `/__aigo/egress-proxies` with `ENOENT`. Editing them would conflict on every sync, so the fork test above stands in for them.
- **Upstream search (2026-12-22)**: `gh search issues 'proxy test exit IP' --repo yetone/magpie` (0), `gh search prs 'proxy test exit IP' --repo yetone/magpie` (0), `gh search issues 'saved proxy reachable green dot' --repo yetone/magpie` (0), `gh search prs 'saved proxy reachable green dot' --repo yetone/magpie` (0), `gh search issues 'proxy saved preset' --repo yetone/magpie` (0), `gh search prs 'proxy saved preset' --repo yetone/magpie` (0).
- **Verify**:
  - `NODE_PATH=<node_modules that holds playwright> node internal/gui/tests/aigo-proxy-check.test.cjs` → `# pass 2`, `# fail 0`
  - `go test -count=1 -run TestAIGOProxiesAssetEmbedded ./internal/gui` → `ok github.com/yetone/magpie/internal/gui`

## Sync History

- **2026-12-22**: Initial fork on `v0.1.5757` (`9c612b18890787c85c2ab7b67b2df940fddb1604`), tag `v0.1.5757-aigo.1` (`ae2b6894963b369c8aa13289cb0268f094c0f347`).
- **2026-12-22**: Created dedicated operating branch `aigo` and merged `v0.1.7041` (`757c20deefb6a63d4462174c5f91a192145c65c5`), tag `v0.1.7041-aigo.1`. Resolved 3 conflicts (`internal/access/models.go` preserving non-widening for `ClosedList`, `internal/gui/assets/app.js` adapting to upstream `proxyRowParts` + `.proxy-at` via `{ after: saved }`, `internal/gui/assets/app.css`). All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Merged upstream `v0.1.7042` (`d6f224b544d2d48613c9e9dcd8c6a7697589e0ce`), tag `v0.1.7042-aigo.1`. Clean merge, no conflicts. P1/P2 patches retained. All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Fixed two saved-proxy GUI bugs on `v0.1.7042`, tag `v0.1.7042-aigo.2`: (1) added `.say` to `.saved-proxy > .who > .sub` in `internal/gui/assets/proxies.js` so proxy test results stay visible under upstream's `@media (hover: hover)` hint-clipping rule in `app.css`; (2) disambiguated `withSavedMode` with `"proxy: Saved"` in `internal/gui/assets/app.js` and `internal/gui/assets/i18n.js` so Korean shows `"저장되어 있는 것"` instead of `"저장했어요"` while keeping save-confirmation toasts as `"저장했어요"`. Drop each fix once upstream resolves it.
