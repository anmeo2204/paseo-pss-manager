# Paseo PSS Manager

Paseo plugin for [Project Skills System (PSS)](https://github.com/anmeo2204/project-skills-system) global maintenance and project skill management sessions.

**Version:** 1.0.0 (prepared; publish only after final approval)  
**Target runtime:** Paseo / `@getpaseo/*` **0.18.1**

## What it does

One compact screen, ordered for daily use:

1. **Project** selector (explicit; required)
2. **Provider** selector (explicit; required)
3. **Manage Project Skills** — one primary button
4. **Global PSS Management** — contextual Install / Verify / Update
5. **Version footer** — PSS Core pin, plugin version, Global revision hint

### Manage Project Skills

Each click creates **one new** native Paseo Agent Session in the selected project with the selected provider and a **unified** management prompt. The Agent discovers `manage-project-skills`, inspects the project (read-only first), discusses recommendations, and waits for explicit approval before any Skill install/update/remove/overwrite.

- Multiple management actions may happen inside that Session.
- Archive when done; a later operation starts a **new** Session from current project state.
- No session database, resume engine, or orchestration layer.
- Existing duplicate-launch protection and navigation-failure handling are preserved.

Session creation ≠ Agent task completion.

### Global PSS Management

Status is inspected automatically when the screen opens. Actions are contextual:

| Status | Action |
|---|---|
| Missing | **Install** — pinned Global Management Skill only (not Project Skills) |
| Installed and matches supported pin | **Verify** — inventory + checksums (not provider runtime discovery) |
| Known older revision eligible for sync | **Update** — synchronize to the supported pin after backup |
| Unknown/customized content or filesystem conflict | Warning + safe resolution guidance (Update blocked) |

Confirmations, filesystem safety, backup, recovery, and concurrency protections are unchanged. There is **no** automatic latest-release update.

## Pin

| Field | Value |
|---|---|
| Release | `v1.0.0` |
| Commit | `b5b0c7013783a7528e2e1749dad4317da9c68e59` |
| Source | `https://github.com/anmeo2204/project-skills-system.git` |
| Target | `~/.agents/skills/manage-project-skills/` |

Global Update means: synchronize installed `manage-project-skills` to this pinned release. It is not “upgrade to latest upstream HEAD”.

Known verifiable revisions (exact file hashes) are listed in `shared/pss-pin.ts`, including the earlier pilot install.

## Requirements

- Paseo Desktop / daemon **0.18.1**
- Plugins enabled on the host
- A CLI matching the daemon version when using the command line (`npx @getpaseo/cli@0.18.1` is fine; an older global `paseo` may reject current daemon config)

## Install

```bash
npx @getpaseo/cli@0.18.1 plugin install /absolute/path/to/paseo-pss-manager
npx @getpaseo/cli@0.18.1 plugin reload paseo-pss-manager
```

Or install the directory from **Paseo Settings → Plugins**.

## Usage

1. Open **PSS Manager** from the sidebar.
2. Choose a registered Paseo **project** and a ready **provider** (required; no defaults).
3. Click **Manage Project Skills**. Follow the Agent Session: review recommendations, approve changes explicitly, then verify.
4. If the prompt was sent but the session UI did not open, open that **existing** agent — do not start a duplicate.
5. For later maintenance, start a new Manage session (optionally with a different provider). Context is rebuilt from the project, not from archived sessions.
6. Use **Global PSS Management** below for Install / Verify / Update of the Global Management Skill only. **Verify** is always safe when shown; confirm before **Install** or **Update**.

## Development

```bash
npm install
npm run typecheck
npm test
```

Runtime acceptance harnesses:

```bash
# M2 isolated daemon + disposable HOME (Global matrix)
node --import tsx scripts/m2-runtime-acceptance.mjs

# M3 UX on a running daemon (disposable setup + maintenance Manage sessions)
node --import tsx scripts/m3-ux-acceptance.mjs
```

## Layout

```text
index.client.tsx      # screen + sidebar registration
index.server.ts       # Global RPCs
client/main-screen.tsx
server/global-pss.ts  # install / update / verify
shared/               # pin, prompts, rpc, session helpers
prompts/manage.md     # unified management prompt
scripts/              # runtime acceptance harness
docs/reports/         # M0–M3 reports
```

## Reports

- `docs/reports/M0-sdk-validation.md`
- `docs/reports/M1-implementation.md`
- `docs/reports/M1.1-final-fix.md`
- `docs/reports/M2-runtime-acceptance.md`
- `docs/reports/M2.1-live-ui-acceptance.md`
- `docs/reports/M3-ux-workflow-simplification.md`
