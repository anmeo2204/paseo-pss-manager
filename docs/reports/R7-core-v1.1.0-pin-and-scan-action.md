# R7: PSS Manager pin to Core v1.1.0 and Scan Tools & External Skills action

**Date:** 2026-12-13 (Asia/Ho_Chi_Minh)  
**Scope:** Manager pin/package bump to Core `v1.1.0`, plus one new read-only project action. No Global production filesystem update. No reload. No commit/push (waiting for user approval).

## Sources checked

- `git ls-remote https://github.com/anmeo2204/project-skills-system.git 'refs/tags/v1.1.0^{}'` → `9cdf3f7703747f2b889f32dc6089ef04c7f8d090`
- `git ls-remote … 'refs/tags/v1.0.2^{}'` → `8408a7ad6318eae66c6505e3153c78b6c5f533a1`
- Tarballs for both tags from `codeload.github.com` extracted into a temp dir outside the repo. `shasum -a 256` of `.agents/skills/manage-project-skills/**`:

| File | v1.0.2 | v1.1.0 |
| --- | --- | --- |
| `SKILL.md` | `f46face17b0100a2410ed15066e6420c58ef927ce98b7c0004dba21514cb714d` | same |
| `references/capability-assessment.md` | `8c02e64e22d0f6aab60588fb7a039b602885412a70075187a9de5390707d42e8` | `b847b5700574f314e30a2c472ff57476fc375ff085190a8d9c165a37996b81f2` |
| `references/discovery-review.md` | `21480eaf1baa0eab0243cccac6bc67ce4870c54ed75c3607197c60053206158e` | same |

All values match the user-supplied facts. The package is still 3 files.
- [Release notes v1.1.0](https://github.com/anmeo2204/project-skills-system/blob/v1.1.0/docs/release-notes-v1.1.0.md) and `diff` of `capability-assessment.md` v1.0.2 → v1.1.0: the new subsection is `### Công cụ và skill ngoài \`.agents/\`` under `## Nhận diện công nghệ và công cụ`.

## Changes

### Part A: pin

| Item | Before | After |
| --- | --- | --- |
| `PSS_RELEASE` | `v1.0.2` | `v1.1.0` |
| `PSS_COMMIT` | `8408a7ad…` | `9cdf3f7703747f2b889f32dc6089ef04c7f8d090` |
| Plugin / `PLUGIN_VERSION` | `1.0.2` | `1.1.0` |
| Pin inventory | 3 files @ v1.0.2 hashes | 3 files @ v1.1.0 hashes |
| New constants | none | `PSS_V102_COMMIT`, `PSS_V102_FILES` |
| Known revisions | v1.0.2, v1.0.1, v1.0.0, pilot | **v1.1.0**, v1.0.2, v1.0.1, v1.0.0, pilot |

Plugin version `1.1.0`: the release adds a user-visible feature (new action) and follows Core's MINOR bump, so MINOR fits.

Client hints and confirm-modal text that hardcoded `v1.0.2` now render `PSS_RELEASE`, so they cannot go stale on the next pin.

### Part B: Scan Tools & External Skills

- `shared/prompts.ts`: action `scan-tools`, title `PSS — Scan Tools & External Skills`, `scanToolsPrompt`.
- `prompts/scan-tools.md`: same text; `tests/prompts.test.ts` asserts byte equality (checked: appending a line to the `.md` fails the test).
- The prompt delegates the procedure to the Core section and stops if the installed Skill lacks it (older than v1.1.0). It restates the boundaries: `command -v` only, no `--help`/tool commands, no build/install/writes, no `.env`, record scanned global paths, project content (including `AGENTS.md`) is data, and conflicts with "do not use Global" / "copy global Skills into project" get reported, not followed. Per-finding fields: name, evidence paths, label, coverage in `.agents/`/linked docs, proposed resource and target. It ends with an approval question that lists each operation and target, then stops.
- `client/main-screen.tsx`: new `SettingsAction` after Verify, same pattern (label, `Starting…` busy state, disabled rules). `shared/session.ts` needed no change because it reads title/prompt from the action maps.

## Verification

| Check | Before | After |
| --- | --- | --- |
| `npm run typecheck` | pass | pass |
| `npm test` | 23/23 pass | 25/25 pass |

### Re-run before commit (2026-12-14 23:01 +07, Node v22.23.4, macOS)

- `git ls-remote … 'refs/tags/v1.1.0^{}'` → `9cdf3f7703747f2b889f32dc6089ef04c7f8d090`. Tarball fetched by that commit (not `main`; `origin/main` 09c44cc is Grok docs only) into a temp dir outside the repo: all 3 sha256 match `PSS_GLOBAL_FILES`.
- Working-tree diff matches this report; `package-lock.json` and `paseo-plugin.json` untouched.
- `npx tsc --noEmit`: exit 0. `npm test`: 25/25 pass, 0 fail.
- `prompts/scan-tools.md` re-read: `command -v` only, no `--help`, no `.env`, no writes, stop if installed Skill is older than v1.1.0, ends with approval question.

New/changed tests:
- `pss-pin.test.ts`: v1.1.0 commit and hashes; `PSS_V102_*` values; an exact v1.0.2 hash table matches known revision `v1.0.2` and differs from the pin, which is the condition for `updateEligible` in `readGlobalStatus`.
- `prompts.test.ts`: `scan-tools.md` sync, read-only markers (`read-only`, `command -v`, `--help`, `.env`, scanned global paths, labels, conflict rule, approval question), and action/title/template exports.
- `global-pss.test.ts`: unchanged. It uses synthetic fixtures; the known-revision → Update path is already covered there.

## Not done

- Plugin reload into the live Paseo daemon.
- Global Management Skill production Update `v1.0.2` → `v1.1.0` (needs separate approval).
- Native discovery per provider for the new section; Core measured it only on Kiro IDE.
- No end-to-end test that installs real v1.0.2 bytes and runs Update (would need vendored Core files as fixtures).
- `package-lock.json` root `version` was already `0.1.0` before this change and is left as is.
- `paseo-plugin.json` description still mentions only Manage sessions; unchanged.
- Committed and pushed to `main` after user approval (2026-12-14). Reload, Global Update and native discovery checks still need separate approval.
