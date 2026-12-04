# M1 Implementation — Paseo PSS Manager

**Date:** 2026-12-04  
**Baseline commit:** `ce3cb67a8f34bace1213bd2d364ae79f37a58538` (M0)  
**PSS baseline:** `v1.0.0` (`b5b0c7013783a7528e2e1749dad4317da9c68e59`)  
**Paseo / SDK target:** `0.18.1`  
**Verdict for M2:** **CONDITIONAL GO**

---

## Implemented features

- Plugin foundation: `paseo-plugin.json`, `index.client.tsx`, `index.server.ts`, one sidebar screen (no workspace panel).
- Global PSS status + Verify / Install / Update RPCs with confirmation on mutating actions.
- Project + Provider selectors via native `projects.list` and `providers.waitForReady`.
- Four project actions launching sessions through `workspaces.open` → `agents.create` → placement check → `send` → `navigation.openAgent`.
- Four prompt templates under `prompts/` (mirrored in `shared/prompts.ts`).
- Automated tests with filesystem/session fixtures (no production daemon install).
- README with install/usage notes.

## Build and test results

Commands run in this workspace:

```text
npm run typecheck  → pass
npm test           → 13/13 pass
```

Suites: global PSS contracts, prompt template sync, provider filtering, session launcher.

## Global command contracts

Source of truth: PSS `v1.0.0` docs (`docs/reports/global-management-skill-installation.md`, `docs/reports/real-project-pilot-onboarding.md`, release notes) — **no PSS CLI**.

| Action | Behavior |
|---|---|
| **Verify** | Read-only. Inventory must be exactly `SKILL.md` + `references/discovery-review.md`. SHA-256 must match pin. Symlinks/extra files → conflict. Explicitly **not** runtime provider verification. |
| **Install** | Requires `confirmed: true`. Fetches pinned commit via `git fetch`/`checkout`, stages outside discovery, verifies hashes, renames into `~/.agents/skills/manage-project-skills/`. Refuses if target already exists (unless already matching pin → no-op). No provider copies, no Paseo config changes. |
| **Update** | Requires confirmation. Refuses inventory/symlink conflicts. Snapshots current tree outside discovery, replaces whole skill directory with pinned content, re-verifies. Hash mismatch vs pin is treated as outdated/divergent content (backup first); inventory conflicts still block. |

### Pin (M1)

| Field | Value |
|---|---|
| Release | `v1.0.0` |
| Commit | `b5b0c7013783a7528e2e1749dad4317da9c68e59` |
| `SKILL.md` SHA-256 | `dcdd0f40c1ba22c5f2730d4a2063552b727e71a35c98cb3d033270b1badf7f30` |
| `references/discovery-review.md` SHA-256 | `8bcdfaa0163b90e6d764e812683727aeb1173de85048a6b855af6c4490dffc15` |

**Documented ambiguity (not invented away):** the earlier pilot pin used commit `18aaeed…` with different file hashes. PSS docs record A4 (sync installed global skill to release tip) as not completed at release gate text. M1 deliberately pins the **tagged `v1.0.0` tip** and records this divergence.

## Known limitations

- Plugin was **not** installed into the production Paseo daemon (M1 constraint).
- Global CLI on this host may still be older than 0.18.1; use a matching CLI or the app UI when installing the plugin later.
- `navigation.openAgent` may be unavailable on some clients; launcher still creates/sends and reports fallback text.
- Provider model/mode use native defaults only (no extra selectors).
- Update cannot distinguish “pristine older revision” from “local edit” without a stored prior-pin sidecar; it warns via status hashes, requires confirmation, and always snapshots before replace.
- Verify is static checksum/inventory only.

## Runtime verification still required

1. Install plugin into a non-production / reviewed daemon on Paseo 0.18.1.
2. Open PSS Manager on Desktop and Mobile layouts.
3. Global Verify on missing / installed / conflict fixtures.
4. Confirmed Install + Update against a disposable `HOME` or isolated skills directory if possible.
5. Project Scan/Setup/Verify/Update: correct `cwd`, provider, prompt, and session open.
6. Duplicate-click / in-flight action disabling.
7. Confirm read-only prompts do not instruct writes; Setup/Update ask for approval.

## Proposed M2 acceptance tests

1. Desktop + Mobile smoke of all seven actions.
2. Isolated-home Global Install/Update/Verify against the pinned commit (network git allowed).
3. Overwrite and inventory-conflict refusals on a real filesystem.
4. Session placement mismatch archive path with a stub provider if available.
5. Regression: prompt files stay byte-synced with `shared/prompts.ts`.
6. Optional: persist last-applied pin metadata to improve update “local edit” detection.

## Conclusion

**CONDITIONAL GO for M2** — MVP code, typecheck, and automated tests are in place; production daemon install and live UI/session acceptance remain for M2 after review.
