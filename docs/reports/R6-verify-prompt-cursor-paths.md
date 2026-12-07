# R6 — Verify prompt sync for Cursor `paths` limitation

**Date** — 2026-12-07 (Asia/Ho_Chi_Minh)  
**Trigger** — PSS Core `e333b5f` documented that Cursor Agent CLI/ACP omits Project Skills with `paths:` from `<agent_skills>` while unscoped skills and Global `manage-project-skills` still appear ([Core report](https://github.com/anmeo2204/project-skills-system/blob/main/docs/reports/cursor-project-skills-paths-discovery.md)).

## Scope

- Update **Verify Project Skills** prompt only (`prompts/verify-project-skills.md` ↔ `shared/prompts.ts`).
- Keep Core pin `v1.0.2` unchanged (Global Skill bytes unchanged).
- No Global Install/Update; no golang-core source edits.

## Changes

1. Inventory must note optional `paths` frontmatter.
2. Native discovery scores Global vs Project separately (PARTIAL when they differ).
3. Cursor path-scoped ABSENT + inventory PASS → documented Core limitation, not install/lock failure; no `.cursor/skills` mapping-only “fix”.
4. Skill selection does not require PASS for path-scoped-only Cursor inventories under that limitation.
5. Explicit rule: filesystem inventory PASS ≠ native catalog discovery PASS.
6. README Verify bullet + this report; prompt unit tests extended.

## Verification

```bash
npm test -- tests/prompts.test.ts
```
