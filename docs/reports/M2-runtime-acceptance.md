# M2 Runtime Acceptance — Paseo PSS Manager

**Date:** 2026-12-04  
**Baseline commit:** `ac984c372daf063a5f91b95ee929c25d783e5b42`  
**Working tree commit:** see git history after this report  
**PSS pin:** `v1.0.0` / `b5b0c7013783a7528e2e1749dad4317da9c68e59`  
**Verdict:** **CONDITIONAL GO** for release v1.0.0

Functional Global + Project acceptance passed on an isolated Paseo 0.18.1 daemon. Desktop/Mobile visual layout screenshots were not captured because the production Desktop-managed daemon was not modified and the isolated daemon was not paired into Desktop/Mobile UI.

---

## 1. Runtime environment

| Item | Value |
|---|---|
| Paseo Desktop | 0.18.1 (`/Applications/Paseo.app`) |
| Isolated daemon | 0.18.1 · `127.0.0.1:6877` · home `/tmp/paseo-pss-manager-m2-iso` |
| Isolated `HOME` (Global target) | `/tmp/paseo-pss-manager-m2-userhome` |
| Plugin install | directory → `paseo-pss-manager` · status **running** |
| CLI used | `npx @getpaseo/cli@0.18.1` (global CLI remains 0.12.0; not upgraded) |
| Production daemon | left unchanged (not used for plugin install / Global actions) |
| Real Global PSS | checksum-verified unchanged before/after |

PSS pin closure: `refs/tags/v1.0.0^{}` = `b5b0c701…` matches `shared/pss-pin.ts`. File hashes match upstream tip for `SKILL.md` and `references/discovery-review.md`.

Evidence JSON: `docs/reports/m2-runtime-evidence.json`  
Harness: `scripts/m2-runtime-acceptance.mjs`

---

## 2. Build and test results

```text
npm run typecheck  → pass
npm test           → 20/20 pass
plugin install     → running on isolated daemon
plugin reload      → running after M2 fix
```

---

## 3. Seven-action acceptance matrix

| # | Action | Result | Evidence |
|---|---|---|---|
| 1 | Global Verify | **PASS** | Missing → non-destructive; installed → pin checksum match |
| 2 | Global Install | **PASS** | Installs pin into disposable HOME; repeat Install is no-op |
| 3 | Global Update | **PASS** | Pilot `18aaeed` → pin; backup preserved; custom + symlink refused |
| 4 | Project Scan | **PASS** | Codex session create+prompt; cwd/provider correct; 1 new session |
| 5 | Project Setup | **PASS** | Same session-launch contract |
| 6 | Project Verify | **PASS** | Same session-launch contract |
| 7 | Project Update | **PASS** | Same session-launch contract |

Notes:

- Session-launch success ≠ Agent task success. Agents were archived after launch checks; task completion was not asserted.
- Scan/Verify prompts are read-only; Setup/Update prompts require explicit approval before writes.
- Explicit Project + Provider selection enforced in UI/launcher (empty placeholders; no silent first-item).
- No workspace selector; `workspaces.open(projectRoot)` only.
- No silent retry on uncertain create/prompt delivery (M1.1 session contract).

Global isolation checks:

- Target path under disposable HOME only.
- Real `~/.agents/skills/manage-project-skills` checksums unchanged.
- Staging-time external edit refusal covered by unit test + pre-replacement revalidation (defect fixed in M2).

---

## 4. Provider compatibility matrix

### Isolated daemon (plugin installed)

| Provider | Snapshot | Session smoke |
|---|---|---|
| Codex | ready | **PASS** full 4-action matrix |
| Claude | ready | **PASS** scan smoke |
| Antigravity | error (no models) | n/a on isolated |
| Copilot / OpenCode / Pi / Muse / OMP | unavailable | n/a |

### Production daemon (plugin **not** installed; disposable project only)

| Provider | Session-launch smoke (scan) |
|---|---|
| Cursor | **PASS** |
| Kiro | **PASS** |
| Antigravity | **PASS** |
| Codex | **PASS** |

---

## 5. Screenshots / UI evidence

| Check | Status |
|---|---|
| Plugin loads | **PASS** — `plugin ls` status `running`; logs `Plugin ready` |
| Sidebar registration | **PASS** (code) — `addSidebarHeaderItem` + `SidebarRow` title “PSS Manager” |
| Single-screen UI | **PASS** (code) — one `addScreen` (`main` / `MainScreen`) |
| Desktop/Mobile live layouts | **BLOCKED** — Desktop is bound to production `~/.paseo`; installing there violates M2 isolation. Isolated daemon was not relay-paired into Desktop/Mobile. |
| Loading / disabled / confirm / error states | **PASS** (code + RPC) — Settings busy flags, Update disable when not `updateEligible`, Modal confirm for Install/Update, toast error paths |

**Blocker for live Desktop screenshots:** pair Desktop/Mobile to the isolated daemon (`PASEO_HOME` / pairing) *or* approve a non-production install into a disposable Desktop profile. Do not bypass isolation.

---

## 6. Defects fixed in M2

1. **Update TOCTOU after staging** — `updateGlobal` now revalidates the target immediately after `materializePinnedSkill` and before replacement. External edits / revision changes during staging refuse the update without overwriting. Covered by `tests/global-pss.test.ts`.

No new architecture. No new features.

---

## 7. Remaining limitations

- Desktop/Mobile visual acceptance still needs a paired UI session or approved disposable Desktop install.
- Known-revision allowlist remains pin + pilot only.
- Concurrent Global lock is per plugin-server process.
- Antigravity not usable on the isolated daemon profile used here (ready on production).
- Global CLI on PATH remains 0.12.0; use matching 0.18.1 CLI via `npx`/`--home` for daemon ops.
- Release tag/publish not performed (awaiting final approval).

---

## 8. Installation instructions (release-ready)

Requirements: Paseo Desktop/daemon **0.18.1**, plugins enabled.

```bash
# Prefer a CLI that matches the daemon (do not rely on an older global paseo):
npx @getpaseo/cli@0.18.1 plugin install /absolute/path/to/paseo-pss-manager
npx @getpaseo/cli@0.18.1 plugin reload paseo-pss-manager
```

Or install from Paseo Settings → Plugins (directory / git source).

Usage:

1. Open **PSS Manager** from the sidebar.
2. Global: Verify anytime; confirm before Install/Update. Update only syncs **known** revisions to pinned `v1.0.0`.
3. Project: select Project and Provider explicitly, then Scan / Setup / Verify / Update.
4. Follow the opened agent session; do not start a duplicate if navigation fails after prompt send.

Target pin: PSS `v1.0.0` (`b5b0c701…`) → `~/.agents/skills/manage-project-skills/`.

---

## 9. Recommendation

**CONDITIONAL GO** for release **v1.0.0**.

Conditions before publish:

1. Human Desktop/Mobile visual check after approved install path (or isolated UI pair).
2. Explicit final release approval (no tag/publish in M2).

Stop after M2 — waiting for final release approval.
