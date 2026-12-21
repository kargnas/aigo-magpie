# AGENTS-fork.md — AIGO Fork of Magpie

This repository (`kargnas/aigo-magpie`, private) is the AIGO fork of [`yetone/magpie`](https://github.com/yetone/magpie).

- **Upstream remote**: `upstream` → `https://github.com/yetone/magpie.git`
- **Last synced upstream tag**: `v0.1.5757` (`9c612b18890787c85c2ab7b67b2df940fddb1604`)
- **Fork release tag**: `v0.1.5757-aigo.1`
- **Sync discipline**: Preserve full upstream history via `git merge <upstream-tag>` (never rebase/squash). Keep every fork change minimal and isolated in dedicated files whenever possible.

## Current Patches

### P1 — Closed Account Scope List (`*/-`)

**Purpose**: AIGO issues one Magpie gateway key per member scope (`POST /v1/magpie/keys`) and requires deny-by-default semantics so providers added later are never opened automatically. Upstream's `AllowsAccount` opens any unnamed provider by default.

**Files**:
- `internal/access/accounts.go` — `ClosedList = "*/-"` constant; `CleanAccounts` keeps `*/-` once without resolving `*`; `AllowsAccount` treats `*/-` as naming every provider so only listed accounts pass.
- `internal/access/models.go` — `HeldModels` skips `*/-` so a closed key with no models never gets `*/*`.
- `internal/access/issue.go` — `foldAccounts` intersects strictly when either issuer or child holds `*/-`.
- `internal/access/aigo_closed_list_test.go` — Unit tests for `CleanAccounts`, `HeldModels`, and `foldAccounts` with `*/-`.
- `internal/gateway/aigo_scope_test.go` — End-to-end gateway test (`TestAIGOClosedScope`) against `httptest` providers verifying closed keys block late-added providers.

**Upstream status**: No upstream PR open. If upstream adopts `*/-` or equivalent closed-list semantics, drop P1 during the merge that pulls it in.

### P2 — AIGO Egress Proxy Picker in Magpie GUI

**Purpose**: When Magpie's GUI runs behind AIGO (`aigo serve` GUI listener), admins can pick AIGO-discovered host egress proxies (`172.28.0.1:1081..1090` etc.) directly from a native dropdown beside every custom proxy input and one-click import discovered healthy proxies into Settings › Network › Saved Proxies.

**Files**:
- `internal/gui/assets/aigoproxies.js` (new, self-contained) — Fetches `GET /__aigo/egress-proxies` (and `POST /__aigo/egress-proxies/scan` on rescan) from same-origin AIGO GUI proxy. Silent no-op on 404 or `{ configured: false }`, so standalone Magpie behavior is unchanged. Exposes `window.aigoProxyAttach(container, addr, opts)` (mirrors `addr` `off`/`gone`/`hidden` state, opens native `openProtoMenu`) and `window.aigoProxyImportBtn(valContainer, existingProxies, done)`.
- `internal/gui/assets/app.js` — 1-line lazy `import("./aigoproxies.js")` hooks in `proxyPicker`, `proxyLine`, and `proxyRow`.
- `internal/gui/assets/signsheets.js` — 1-line lazy hook in `signInProxyForm`.
- `internal/gui/assets/proxies.js` — 1-line lazy hooks in `renderSavedProxies` (import button) and `proxyFormRow` (dropdown beside URL input when `kind === "proxy"`).
- `internal/gui/assets/app.css` — 2 lines for `.aigo-proxy-pick` layout and `.off`/`.gone` visibility.
- `internal/gui/aigo_proxies_embed_test.go` (new) — Verifies `assets/aigoproxies.js` is embedded in `assets` FS.

**Upstream status**: AIGO-specific integration (`/__aigo/egress-proxies`). Keep minimal 1-line hook sites to minimize merge conflicts on upstream GUI updates.

## Verification

Run after every patch edit or upstream merge:

```sh
# P1 tests (matches magpie/Dockerfile)
CGO_ENABLED=0 go test -tags nogui -count=1 ./internal/access/...
CGO_ENABLED=0 go test -tags nogui -count=1 -run '^(TestAIGOClosedScope|TestGatewayKeyAccounts.*|TestGatewayKeyKeptOut.*|TestGatewayKeyAccountGroups.*|TestGroupAccounts.*|TestGroupMemberAccount.*|TestGroupBoundToKeys.*|TestGroupKeys.*|TestIssuedKey.*|TestKeysEndpointWhoMayIssue|TestAgentAccounts.*|TestRemoteHold.*|TestHeldKeyToldNoAccounts|TestAccountsList.*)$' ./internal/gateway/

# P2 JS syntax & Go embed check
node --check internal/gui/assets/aigoproxies.js
node --check internal/gui/assets/app.js
node --check internal/gui/assets/signsheets.js
node --check internal/gui/assets/proxies.js
go test -count=1 -run TestAIGOProxiesAssetEmbedded ./internal/gui

# Linux nogui binary build (matches container target)
GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags nogui,grpcnotrace -o /dev/null .
```

## Syncing Upstream Releases

1. `git fetch upstream --tags`
2. `git merge <new-upstream-tag>` — resolve conflicts in the listed P1/P2 files only.
3. Re-run all verification commands above (plus sharded `./internal/gateway/` tests when upstream changes gateway access/routing).
4. Update `Last synced upstream tag` and `Fork release tag` in this file, commit, tag `<new-upstream-tag>-aigo.1`, and push `main` and the tag to `origin`.
5. Update `magpie/UPSTREAM` and `MAGPIE_RUNTIME` digest in `kargnas/aigo`.
