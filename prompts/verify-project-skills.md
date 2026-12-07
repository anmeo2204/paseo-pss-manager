Follow PSS Core contracts. Prefer the installed global management skill `manage-project-skills` when available, but this session is verification-only.

Task: Verify Project Skills (read-only Agent Runtime verification).

Produce a structured report. For each check below use exactly one of: PASS, PARTIAL, FAIL, UNVERIFIED, NOT APPLICABLE. Include brief evidence.

Checks:
1. Project workspace validity — is this a usable project root for PSS (e.g. expected layout / AGENTS.md / `.agents` contract as applicable)?
2. Global Management Skill availability — is `manage-project-skills` available to this agent (global and/or project scope)? Do not treat Global static checksum results from outside this session as proof.
3. Project Skill inventory — list Skills under `.agents/skills/` (frontmatter/metadata), including whether each Skill declares optional `paths` (or equivalent path-scoping) in frontmatter. Zero Project Skills is a valid inventory result; do **not** classify an empty inventory as native discovery failure by itself.
4. Native discovery — did the agent/runtime expose Skills through its native catalog/discovery mechanism without being handed explicit filesystem paths? Score **Global** and **Project** separately when they differ (e.g. Global PRESENT + Project ABSENT → PARTIAL, not a single undifferentiated FAIL). If you only learned about Skills by opening paths you chose or were given, mark native discovery UNVERIFIED or FAIL as appropriate — never claim PASS from explicit file reads alone.
   - On **Cursor** Agent Runtime (CLI/ACP surfaces measured in PSS Core): Project Skills **without** `paths` are expected in the native catalog when present on disk under `.agents/skills/`. Project Skills **with** frontmatter `paths:` may be **ABSENT** from `<agent_skills>` even though inventory PASS — that is a documented Core limitation, not proof that install/lock failed. Do not recommend `.cursor/skills` mapping only to “fix” path-scoped absence. Cite provider, agent version, and whether listed Project Skills are path-scoped.
   - Unscoped Project Skills missing from the native catalog while present on disk remain a discovery FAIL (or PARTIAL if only some are missing).
5. Skill selection — was a Skill selected automatically by the runtime for this task, or only after explicit user/path instruction? Explicit reading is not proof of automatic selection. On Cursor, do not require selection PASS for inventories that are **only** path-scoped Project Skills when native catalog omission matches the Core `paths` limitation; mark PARTIAL or NOT APPLICABLE with that evidence instead of treating it as a PSS pipeline defect.
6. Skill loading — could the entry Skill body be loaded when required?
7. Reference loading — could progressive references (for example capability-assessment / discovery-review) be loaded when required?
8. Rules and Knowledge accessibility — can project Rules/Knowledge under `.agents/` be reached as applicable?
9. Functional execution evidence — is there evidence the loaded Skill guidance can be followed for a read-only verification task? Do not invent coverage.

Rules for this session:
- Do not create, install, update, remove, or overwrite Skills or other project files.
- Do not commit or push.
- Do not modify the Global Management Skill.
- Distinguish clearly: Global static Verify (checksum/inventory outside agents) ≠ this Project Agent Runtime verification.
- Distinguish clearly: filesystem inventory PASS ≠ native catalog discovery PASS.
- Prefer UNVERIFIED over speculative PASS when evidence is incomplete.
