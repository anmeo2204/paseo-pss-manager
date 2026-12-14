# Paseo PSS Manager

Paseo plugin for [Project Skills System (PSS)](https://github.com/anmeo2204/project-skills-system) global maintenance and project skill management sessions.

**Version:** 1.1.0 (plugin package; Core pin `v1.1.0`)  
**Target runtime:** Paseo / `@getpaseo/*` **0.18.1**

## What it does

One compact screen:

1. **Project** selector (explicit; required)
2. **Provider** selector (explicit; required)
3. **Manage Project Skills** — one Agent Session per click
4. **Verify Project Skills** — one read-only Agent Runtime verification Session per click
5. **Scan Tools & External Skills** — one read-only scan Session per click
6. **Global Management Skill** — contextual Install / Verify / Update (static host checks)
7. **Version footer** — PSS Core pin, plugin version, Global revision hint

### Project actions

Each click creates **one new** native Paseo Agent Session in the selected project with the selected provider.

- **Manage** — unified management prompt; initial analysis read-only; Skill changes need explicit approval.
- **Verify Project Skills** — structured runtime verification (PASS / PARTIAL / FAIL / UNVERIFIED / NOT APPLICABLE). Does not mutate Skills or project files. Explicit file reads are not proof of native discovery. Scores Global vs Project catalog separately; on Cursor, path-scoped Project Skills (`paths:` frontmatter) may be absent from `<agent_skills>` per PSS Core limitation.
- **Scan Tools & External Skills** — runs the Core `v1.1.0` capability-assessment section "Công cụ và skill ngoài `.agents/`": finds tools, agent configs and global Skills the project uses but `.agents/` does not describe. Read-only (CLI checks via `command -v` only, no `.env`), labels each finding verified / hypothesis / unverified, and ends with an approval question. Stops if the installed Global Skill is older than `v1.1.0`.

Global static Verify ≠ Project Agent Runtime verification.

### Global Management Skill

Status is inspected automatically. Actions are contextual:

| Status | Action |
|---|---|
| Missing | **Install** — pinned three-file Global Skill only |
| Installed and matches supported pin | **Verify** — inventory + checksums (static) |
| Known older revision (e.g. exact `v1.0.2` / `v1.0.1` / `v1.0.0`) | **Update** — sync to pinned `v1.1.0` after backup (confirmation required) |
| Unknown/customized or filesystem conflict | Warning; Update blocked |

No automatic latest-release tracking. Production Global updates require separate approval.

## Pin

| Field | Value |
|---|---|
| Release | `v1.1.0` |
| Immutable commit | `9cdf3f7703747f2b889f32dc6089ef04c7f8d090` |
| Source | `https://github.com/anmeo2204/project-skills-system.git` |
| Target | `~/.agents/skills/manage-project-skills/` |
| Files | `SKILL.md`, `references/capability-assessment.md`, `references/discovery-review.md` |

Known revisions for safe Update include exact `v1.0.2` and `v1.0.1` (three files), `v1.0.0` (two files), and the earlier pilot install. See `shared/pss-pin.ts` and Core [v1.1.0 release notes](https://github.com/anmeo2204/project-skills-system/blob/v1.1.0/docs/release-notes-v1.1.0.md).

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
docs/reports/   # M0–M3, R3–R7
```
