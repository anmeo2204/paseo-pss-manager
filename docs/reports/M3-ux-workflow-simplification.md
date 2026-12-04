# M3 UX & Workflow Simplification — Paseo PSS Manager

**Date:** 2026-12-04  
**Baseline:** `59dec62` (M2.1) → this milestone on `main`  
**Paseo:** 0.18.1 · daemon `127.0.0.1:6767` (`~/.paseo`)  
**PSS pin:** `v1.0.0` / `b5b0c7013783…`  
**Verdict:** **GO** for review (stop before v1.0.0 publish)

Simplify the plugin into a lightweight PSS entry point: one Manage Project Skills session per launch, contextual Global actions, and a version footer. No orchestration layer, session database, or automatic Global latest-release updates.

---

## 1. Objectives vs delivery

| Objective | Result |
|---|---|
| Reorder UI: Project → Provider → Manage → Global → Version footer | **PASS** (`client/main-screen.tsx`) |
| Replace four Project Action buttons with Manage Project Skills | **PASS** |
| Require explicit Project + Provider | **PASS** (unchanged empty placeholders) |
| One Session per Manage click; unified prompt | **PASS** |
| Initial scan read-only; approval before writes | **PASS** (prompt contract + tests) |
| Global below Project; auto-inspect; contextual actions | **PASS** |
| Version footer without visual priority over Project Management | **PASS** |
| Consolidate prompts; remove obsolete mappings | **PASS** (`prompts/manage.md` only) |
| Reuse launcher, Global backend, RPC, safety | **PASS** (no new architecture) |
| No PSS Core / golang-core / Paseo upgrade / auto Global latest | **PASS** |

---

## 2. Implementation summary

### Project Management

- Single primary control: **Manage Project Skills**.
- `launchProjectSession` always creates one new agent with title `PSS — Manage Project Skills`, label `paseo-pss-manager.action=manage`, and the unified prompt.
- Placement mismatch still archives before prompt send; navigation failure still reports the existing agent id (no duplicate launch guidance).
- Later maintenance = another click → another Session. Context comes from the current project, not archived Sessions.

### Unified prompt (`prompts/manage.md` ↔ `shared/prompts.ts`)

Covers discovery of `manage-project-skills`, stack/PSS inspection, gap/conflict analysis with provenance uncertainty, in-session discussion, explicit approval before mutating Skills, apply-only-approved, verify, and report. Initial analysis stays read-only.

### Global PSS Management

Auto status on open. Contextual UI:

| Status | Shown action |
|---|---|
| Missing | Install |
| Installed + matches pin | Verify |
| Known older revision eligible | Update |
| Unknown/custom or conflict | Warning + safe guidance |

Confirmations, backup, recovery, concurrency lock, and pin semantics unchanged. Install still installs Global Management Skill only.

### Version footer

- PSS Core supported release/commit
- PSS Manager `PLUGIN_VERSION` (`1.0.0`, synced with `package.json`)
- Installed Global revision hint when useful

---

## 3. Verification evidence

### Automated

```text
npm run typecheck  → pass
npm test           → 18/18 pass
```

Global safety regression suite unchanged and still **PASS** (install/update/verify, symlink/conflict, backup restore, staging TOCTOU, concurrency).

### Live disposable workflows (main daemon)

Harness: `scripts/m3-ux-acceptance.mjs`  
Evidence: `docs/reports/m3-ux-evidence.json`

| Check | Result |
|---|---|
| Global status RPC (matches pin) | **PASS** |
| Global Verify | **PASS** |
| Provider discovery (Codex) | **PASS** |
| Setup Manage session (empty `/tmp/m3-pss-setup-*`) | **PASS** — 1 new session, cwd/provider OK, unified prompt sent |
| Maintenance Manage session (separate disposable project) | **PASS** — independent new session after prior archive |
| Real Global PSS checksums unchanged | **PASS** |
| Agent task completion claimed from session create alone | **No** — explicitly not asserted |

Plugin reloaded on main daemon after code changes:

```bash
npx @getpaseo/cli@0.18.1 plugin reload paseo-pss-manager --home "$HOME/.paseo"
```

Other plugins (`paseo-kiro-usage`, `worklane`) left running; no Paseo upgrade.

### UI screenshots

| Surface | Status |
|---|---|
| Desktop live layout after M3 | **PARTIAL** — Assistive Access / window capture unavailable in this environment (same limit as M2.1). Plugin reloaded; code order verified. |
| Mobile layout | **unverified** |

Prior M2.1 screenshot remains at `docs/reports/m21-ui/01-pss-manager-main.png` (pre-M3 seven-action layout). A post-M3 Desktop screenshot should be captured during human review before publish.

---

## 4. Acceptance criteria

| Criterion | Result |
|---|---|
| One primary Project Management button | **PASS** |
| Exactly one Session per launch | **PASS** (harness `new=1`) |
| Correct project root and provider | **PASS** |
| Unified prompt delivered | **PASS** |
| Native Session navigation contract preserved | **PASS** (openAgent path + failure messaging) |
| Setup and later maintenance in separate Sessions | **PASS** |
| No dependency on archived Session context | **PASS** |
| Global actions reflect installation status | **PASS** (code + live Verify when matched) |
| Global safety regression tests pass | **PASS** |
| Desktop/Mobile layouts checked where available | **PARTIAL** (Desktop capture blocked; Mobile unverified) |
| Typecheck + automated tests pass | **PASS** |

---

## 5. Constraints respected

- No PSS Core changes
- No golang-core changes
- No new database, worker, provider adapter, or orchestration engine
- No Paseo upgrade
- No unrelated plugin changes
- No automatic Global release updates
- No release publication in this milestone

---

## 6. Remaining limitations

- Desktop/Mobile visual screenshots for the reordered UI still need human capture.
- Session-launch success ≠ Agent task success; full interactive setup/maintenance inside the Agent remains a human/Session review item.
- Global CLI on PATH may still be older than 0.18.1; use `npx @getpaseo/cli@0.18.1` for daemon ops.

---

## 7. Recommendation

**GO** for M3 review. **Stop** here and wait for approval before **v1.0.0** release publication.

Suggested human review:

1. Open PSS Manager on Desktop; confirm Project → Provider → Manage → Global → Version footer.
2. Optional Mobile glance.
3. Optionally walk one disposable Manage Session through recommendations (Agent content).
4. Grant separate approval for tag/release publish.
