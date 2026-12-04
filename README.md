# Paseo PSS Manager

Paseo plugin for [Project Skills System (PSS)](https://github.com/anmeo2204/project-skills-system) global maintenance and project session launches.

Target runtime: **Paseo / `@getpaseo/*` 0.18.1**.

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

Known verifiable revisions (exact file hashes) are listed in `shared/pss-pin.ts`, including the earlier pilot install. See `docs/reports/M1.1-final-fix.md`.

## Development

```bash
npm install
npm run typecheck
npm test
```

## Install into Paseo (after review)

M1 does **not** install this plugin into the production daemon automatically.

When you are ready:

1. Enable plugins on the target host.
2. Install the directory from Paseo Settings → Plugins, or with a CLI that matches the daemon version:

```bash
paseo plugin install /absolute/path/to/paseo-pss-manager
paseo plugin reload paseo-pss-manager
```

Use a Paseo / CLI build compatible with **0.18.1**. An older global CLI may reject the current daemon config.

## Usage

1. Open **PSS Manager** from the sidebar.
2. Check Global status; Verify is always safe.
3. Confirm before Install or Update.
4. Choose a Paseo project and a ready provider.
5. Run a project action; follow the agent session for PSS Core + `manage-project-skills` work.

## Layout

```text
index.client.tsx      # screen + sidebar registration
index.server.ts       # Global RPCs
client/main-screen.tsx
server/global-pss.ts  # install / update / verify
shared/               # pin, prompts, rpc, session helpers
prompts/              # scan | setup | verify | update
docs/reports/         # M0 / M1 reports
```
