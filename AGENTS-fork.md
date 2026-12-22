# AGENTS-fork.md — AIGO Fork of Magpie

- **Fork repo (`origin`)**: `kargnas/aigo-magpie` (private)
- **Upstream repo (`upstream`)**: `https://github.com/yetone/magpie.git`
- **Operating branch**: `aigo` (default branch)
- **Sync target**: latest stable release tag (`draft == false && prerelease == false`) with published `ghcr.io/yetone/magpie:<ver>` image
- **Last synced upstream ref**: `v0.1.7042` (`d6f224b544d2d48613c9e9dcd8c6a7697589e0ce`)
- **Latest fork release tag**: `v0.1.7042-aigo.2`
- **Merge method**: history-preserving merge commit (`git merge --no-ff`, PR `method=merge`; never rebase/squash/force-push)
- **Push owner**: active AIGO maintainer session on this host (`kargnas`)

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
  - `internal/gui/assets/aigoproxies.js` (`window.aigoProxyAttach`, `window.aigoProxyImportBtn`)
  - `internal/gui/assets/app.js` (`proxyRowParts` covers both `proxyPicker` and `proxyLine` via `{ after: saved }`, plus `proxyRow`, and `withSavedMode` uses disambiguated `"proxy: Saved"` label)
  - `internal/gui/assets/i18n.js` (`"proxy: Saved"` key so Korean renders `"저장되어 있는 것"` on proxy mode buttons without altering the `"Saved": "저장했어요"` save toast)
  - `internal/gui/assets/signsheets.js` (`signInProxyForm`)
  - `internal/gui/assets/proxies.js` (`renderSavedProxies` import button + `.sub.say` so saved-proxy test results stay visible on desktop hover layouts, `proxyFormRow`)
  - `internal/gui/assets/app.css` (`.aigo-proxy-pick`, `.aigo-proxy-pick.off`, `.aigo-proxy-pick.gone`)
  - Test: `internal/gui/aigo_proxies_embed_test.go`
- **Upstream search (2026-12-22)**: `gh search issues 'egress proxy picker' --repo yetone/magpie` (0), `gh search prs 'egress proxy picker' --repo yetone/magpie` (0).
- **Verify**:
  - `for f in aigoproxies.js app.js signsheets.js proxies.js; do node --check "internal/gui/assets/$f"; done` → exit 0
  - `go test -count=1 -run TestAIGOProxiesAssetEmbedded ./internal/gui` → `ok github.com/yetone/magpie/internal/gui`
  - `GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags nogui,grpcnotrace -o /dev/null .` → exit 0

## Sync History

- **2026-12-22**: Initial fork on `v0.1.5757` (`9c612b18890787c85c2ab7b67b2df940fddb1604`), tag `v0.1.5757-aigo.1` (`ae2b6894963b369c8aa13289cb0268f094c0f347`).
- **2026-12-22**: Created dedicated operating branch `aigo` and merged `v0.1.7041` (`757c20deefb6a63d4462174c5f91a192145c65c5`), tag `v0.1.7041-aigo.1`. Resolved 3 conflicts (`internal/access/models.go` preserving non-widening for `ClosedList`, `internal/gui/assets/app.js` adapting to upstream `proxyRowParts` + `.proxy-at` via `{ after: saved }`, `internal/gui/assets/app.css`). All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Merged upstream `v0.1.7042` (`d6f224b544d2d48613c9e9dcd8c6a7697589e0ce`), tag `v0.1.7042-aigo.1`. Clean merge, no conflicts. P1/P2 patches retained. All P1/P2 tests and Linux arm64 `nogui` build passed.
- **2026-12-22**: Fixed two saved-proxy GUI bugs on `v0.1.7042`, tag `v0.1.7042-aigo.2`: (1) added `.say` to `.saved-proxy > .who > .sub` in `internal/gui/assets/proxies.js` so proxy test results stay visible under upstream's `@media (hover: hover)` hint-clipping rule in `app.css`; (2) disambiguated `withSavedMode` with `"proxy: Saved"` in `internal/gui/assets/app.js` and `internal/gui/assets/i18n.js` so Korean shows `"저장되어 있는 것"` instead of `"저장했어요"` while keeping save-confirmation toasts as `"저장했어요"`. Drop each fix once upstream resolves it.
