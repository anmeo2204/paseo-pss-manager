# Paseo PSS Manager

Paseo plugin for [Project Skills System (PSS)](https://github.com/anmeo2204/project-skills-system) global maintenance and project skill management sessions.

**Version:** 1.0.2 (plugin package; Core pin `v1.0.2`)  
**Target runtime:** Paseo / `@getpaseo/*` **0.18.1**

## What it does

One compact screen:

1. **Project** selector (explicit; required)
2. **Provider** selector (explicit; required)
3. **Manage Project Skills** — one Agent Session per click
4. **Verify Project Skills** — one read-only Agent Runtime verification Session per click
5. **Global Management Skill** — contextual Install / Verify / Update (static host checks)
6. **Version footer** — PSS Core pin, plugin version, Global revision hint

### Project actions

Each click creates **one new** native Paseo Agent Session in the selected project with the selected provider.

- **Manage** — unified management prompt; initial analysis read-only; Skill changes need explicit approval.
- **Verify Project Skills** — structured runtime verification (PASS / PARTIAL / FAIL / UNVERIFIED / NOT APPLICABLE). Does not mutate Skills or project files. Explicit file reads are not proof of native discovery. Scores Global vs Project catalog separately; on Cursor, path-scoped Project Skills (`paths:` frontmatter) may be absent from `<agent_skills>` per PSS Core limitation.

Global static Verify ≠ Project Agent Runtime verification.

### Global Management Skill

Status is inspected automatically. Actions are contextual:

| Status | Action |
|---|---|
| Missing | **Install** — pinned three-file Global Skill only |
| Installed and matches supported pin | **Verify** — inventory + checksums (static) |
| Known older revision (e.g. exact `v1.0.1` / `v1.0.0`) | **Update** — sync to pinned `v1.0.2` after backup (confirmation required) |
| Unknown/customized or filesystem conflict | Warning; Update blocked |

No automatic latest-release tracking. Production Global updates require separate approval.

## Pin

| Field | Value |
|---|---|
| Release | `v1.0.2` |
| Immutable commit | `8408a7ad6318eae66c6505e3153c78b6c5f533a1` |
| Source | `https://github.com/anmeo2204/project-skills-system.git` |
| Target | `~/.agents/skills/manage-project-skills/` |
| Files | `SKILL.md`, `references/capability-assessment.md`, `references/discovery-review.md` |

Known revisions for safe Update include exact `v1.0.1` (three files), `v1.0.0` (two files), and the earlier pilot install. See `shared/pss-pin.ts` and Core [closure handoff](https://github.com/anmeo2204/project-skills-system/blob/main/docs/reports/R-release-v1.0.2-closure.md).

## Development

```bash
npm install
npm run typecheck
npm test
```

## Install into Paseo

```bash
npx @getpaseo/cli@0.18.1 plugin install /absolute/path/to/paseo-pss-manager
npx @getpaseo/cli@0.18.1 plugin reload paseo-pss-manager
```

## Layout

```text
index.client.tsx / client/main-screen.tsx
index.server.ts / server/global-pss.ts
shared/pss-pin.ts prompts/ session helpers
docs/reports/   # M0–M3, R3–R5
```
