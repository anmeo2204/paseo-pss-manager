# Paseo PSS Manager

Paseo plugin for [Project Skills System (PSS)](https://github.com/anmeo2204/project-skills-system) global maintenance and project session launches.

**Version:** 1.0.0 (prepared; publish only after final approval)  
**Target runtime:** Paseo / `@getpaseo/*` **0.18.1**

## What it does

One screen with seven actions:

**Global PSS** (local commands via plugin server RPC)

- **Verify** — read-only inventory + SHA-256 check of `~/.agents/skills/manage-project-skills/`
- **Install** — confirmed install of the pinned Global Management Skill
- **Update** — sync a **known** Global revision to the pinned release after backup (blocks local/custom content; does **not** follow latest upstream)

**Project PSS** (native Paseo agent sessions)

- Explicit Project + Provider selectors (no silent defaults)
- **Scan / Setup / Verify / Update** → `workspaces.open(projectRoot)` → create agent → send prompt → `navigation.openAgent`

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
2. Check Global status. **Verify** is always safe (read-only).
3. Confirm before **Install** or **Update**. Update stays disabled for local/custom trees.
4. Choose a registered Paseo **project** and a ready **provider** (required; no defaults).
5. Run a project action. Follow the agent session for PSS Core + Global skill work.
6. If the prompt was sent but the session UI did not open, open that **existing** agent — do not start a duplicate.

Scan and Verify stay read-only. Setup and Update ask the agent for approval before writing files.

## Development

```bash
npm install
npm run typecheck
npm test
```

Isolated runtime acceptance harness (disposable daemon home + disposable `HOME`):

```bash
# daemon already running with matching --home / HOME
node --import tsx scripts/m2-runtime-acceptance.mjs
```

## Layout

```text
index.client.tsx      # screen + sidebar registration
index.server.ts       # Global RPCs
client/main-screen.tsx
server/global-pss.ts  # install / update / verify
shared/               # pin, prompts, rpc, session helpers
prompts/              # scan | setup | verify | update
scripts/              # M2 acceptance harness
docs/reports/         # M0 / M1 / M1.1 / M2 reports
```

## Reports

- `docs/reports/M0-sdk-validation.md`
- `docs/reports/M1-implementation.md`
- `docs/reports/M1.1-final-fix.md`
- `docs/reports/M2-runtime-acceptance.md`
