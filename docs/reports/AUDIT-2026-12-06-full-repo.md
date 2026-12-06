# Full-repo quality audit — paseo-pss-manager

**Date:** 2026-12-06  
**Scope:** Whole repository (plugin client, server Global PSS, shared session/prompts/pin, tests, acceptance scripts).  
**Checks run:** `npm test` (23/23 pass), `npm run typecheck` (pass). No live Paseo daemon exercise in this audit.

---

## What this repo does

Paseo plugin that (1) launches one Manage or Verify Project Skills Agent Session per click, and (2) installs / verifies / updates a pinned Global Management Skill under `~/.agents/skills/manage-project-skills/` with checksum pins and known-revision Update gates.

**Assumed load:** one interactive user on one Paseo host process. Not a multi-tenant server.

**Depth:** Read all production TS/TSX under `client/`, `server/`, `shared/`, entrypoints, and all unit tests. Skimmed acceptance scripts and prior reports. Did not re-run live daemon acceptance or pair Desktop UI.

---

## Must fix

### 1. Update backups live in OS temp and can disappear (`server/paths.ts:L19-20`, `server/global-pss.ts:L337-345`)

- **What this is:** After Global Update, the only lasting rollback copy is under `tmpdir()/paseo-pss-manager-backups/`.
- **Problem:** OS temp cleaners and reboot policies delete that tree. R4.1 already had to copy a durable backup by hand outside discovery because the plugin backup was ephemeral.
- **Fix:** Put `backupRoot` under a durable home path outside skill discovery, e.g. `join(home, ".paseo-pss-manager", "backups")`. Keep staging out of discovery the same way if needed. One layout change; Update/Install call sites stay the same.
- **If we skip it:** A successful Update leaves the user without a reliable rollback days later when temp is wiped.

### 2. Install/Update `rename` between temp and home fails across filesystems (`server/global-pss.ts:L354`, `L561-565`)

- **What this is:** Staged trees are built under `tmpdir()`, then `rename`d into `~/.agents/skills/...`. Update also `rename`s the live target into a `retired` folder under temp.
- **Problem:** Node `rename` cannot cross devices (`EXDEV`). On Linux with tmpfs `/tmp` (and any Mac/home layout where home ≠ temp volume), Install and Update fail. On this machine home and `/tmp` share Data, so local smoke can hide it.
- **Fix:** Stage and retire on the same filesystem as the target — e.g. `join(home, ".paseo-pss-manager", "staging")` — or fall back to `cp` + `rm` when `rename` throws `EXDEV`. Prefer same-volume paths so atomic replace still works.
- **If we skip it:** Some hosts can never Install/Update through the plugin even though unit tests pass (tests keep staging and target on one temp root).

---

## Should fix

### 3. Global mutation lock is only in-process (`server/global-pss.ts:L51-76`)

- **What this is:** A module boolean blocks overlapping Verify/Install/Update in one plugin server.
- **Problem:** A second daemon/plugin process (reload race, second host instance) can still run Install/Update on the same `~/.agents` tree. Revalidation helps Update, but two Installs or overlapping replacement can still fight.
- **Fix:** Smallest durable gate: exclusive lock file under the durable layout dir (e.g. `flock` / `open` with `O_EXCL` sentinel) held for the whole mutation. Keep the in-process flag as a fast path if you want.
- **If we skip it:** Rare double-write under dual processes; expected single-process use usually survives.

### 4. Session placement does not check the selected model (`shared/session.ts:L78-106`)

- **What this is:** Create uses `provider: selection` (`provider/model`). Post-create checks only `cwd`, `provider` id, and optional `modeId`.
- **Problem:** A session that opened on the right provider with the wrong model still gets the prompt. Acceptance only asserted `providerOk`, not model.
- **Fix:** If the agent snapshot exposes model (or the full selection string), compare it to `input.provider.selection` / `model` and archive on mismatch the same way as cwd mismatch. If the API has no model field, document that limit next to the check.
- **If we skip it:** Occasional wrong-model sessions with a misleading “started” toast.

### 5. Failed Update can leave `workRoot` + `retired` in temp forever (`server/global-pss.ts:L613-619`)

- **What this is:** When restore may still need `retired`, cleanup skips deleting `workRoot`.
- **Problem:** After a hard failure, temp keeps large trees with no UI path to clean or promote them into the durable backup root.
- **Fix:** On failure, move `retired` (and manifest) into `backupRoot` if not already snapshotted, then delete `workRoot`. Message already points at `backupPath`.
- **If we skip it:** Disk clutter and confusing dual recovery locations (backup vs retired).

### 6. RPC `error` status is never produced (`shared/rpc.ts:L44-49`, `server/global-pss.ts` status paths)

- **What this is:** Schema and UI handle `status: "error"`, but `readGlobalStatus` only returns missing / installed / conflict, or throws.
- **Problem:** Thrown failures become React Query errors (“Could not read Global status”), not the structured error row the UI already drafts.
- **Fix:** Either wrap unexpected failures in `{ status: "error", ... }` inside the status RPC handler, or delete the unused union arm and UI branches.
- **If we skip it:** Dead schema/UI surface; harder to reason about failure UX.

### 7. Deprecated manage exports still exist (`shared/prompts.ts:L64-67`)

- **What this is:** `MANAGEMENT_SESSION_TITLE` / `MANAGEMENT_ACTION` marked deprecated; only `scripts/m3-ux-acceptance.mjs` still imports them.
- **Problem:** Extra public names to keep forever for one script.
- **Fix:** Point the script at `projectActionTitles.manage` / `"manage"`, then delete the two exports.
- **If we skip it:** Harmless clutter; next reader keeps treating them as real API.

### 8. R5.1 report pin commit disagrees with code (`docs/reports/R5.1-global-update-v1.0.2.md` vs `shared/pss-pin.ts`)

- **What this is:** Code and R5 pin `PSS_COMMIT` to `8408a7ad…`. R5.1 header says Core `@ d9fdb687…`.
- **Problem:** Operators reading R5.1 alone get the wrong immutable commit even though file hashes in that report match the pin.
- **Fix:** Correct the R5.1 header commit to `8408a7ad6318eae66c6505e3153c78b6c5f533a1` (or explain if `d9fdb687` was a different object).
- **If we skip it:** Pin confusion on the next release handoff.

---

## Nice to have

### 9. Verify shares the mutation lock with Install/Update (`server/global-pss.ts:L377-395`)

- **What this is:** Read-only Verify takes the same lock as writers.
- **Problem:** A long Install (git fetch) makes Verify return “already running” instead of a fresh status read. Under one user this is mild.
- **Fix:** Drop the lock around Verify, or use a shared read lock. Writers keep the exclusive lock.
- **If we skip it:** Occasional “already running” on Verify during Install/Update.

### 10. UI gate helpers are untested (`client/main-screen.tsx:L32-67`, `L217-225`)

- **What this is:** Install/Verify/Update visibility and copy live only in the screen component.
- **Problem:** Wrong `showUpdate` / warning wiring would not fail unit tests.
- **Fix:** Extract `statusSummary` / `globalGuidance` / action visibility into a tiny pure module and add one table-driven test (missing → Install, known revision → Update, pin match → Verify, custom → warning only).
- **If we skip it:** Regressions only show up in manual UI checks.

---

## Verdict

Solid pin/Update safety for a single-host Mac-style layout, but **durable backup location and same-filesystem staging/replace should be fixed next** before treating Global Install/Update as portable and recoverable.

**Lean:** about **-4 lines** (deprecated exports) and optionally **-1 schema arm** if unused `error` status is removed rather than wired. No dependency cuts justified.

**Not checked:** Live Paseo Desktop/Mobile UI pairing; real multi-volume Linux Install/Update; git fetch against network in this session; Core repo beyond the pinned hashes already encoded here.

**Left out:** ~smaller style/docs nits beyond finding 8.
