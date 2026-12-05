Follow PSS Core contracts. Prefer the installed global management skill `manage-project-skills` when available, but this session is verification-only.

Task: Verify Project Skills (read-only Agent Runtime verification).

Produce a structured report. For each check below use exactly one of: PASS, PARTIAL, FAIL, UNVERIFIED, NOT APPLICABLE. Include brief evidence.

Checks:
1. Project workspace validity — is this a usable project root for PSS (e.g. expected layout / AGENTS.md / `.agents` contract as applicable)?
2. Global Management Skill availability — is `manage-project-skills` available to this agent (global and/or project scope)? Do not treat Global static checksum results from outside this session as proof.
3. Project Skill inventory — list Skills under `.agents/skills/` (frontmatter/metadata). Zero Project Skills is a valid inventory result; do **not** classify an empty inventory as native discovery failure by itself.
4. Native discovery — did the agent/runtime expose Skills through its native catalog/discovery mechanism without being handed explicit filesystem paths? If you only learned about Skills by opening paths you chose or were given, mark native discovery UNVERIFIED or FAIL as appropriate — never claim PASS from explicit file reads alone.
5. Skill selection — was a Skill selected automatically by the runtime for this task, or only after explicit user/path instruction? Explicit reading is not proof of automatic selection.
6. Skill loading — could the entry Skill body be loaded when required?
7. Reference loading — could progressive references (for example capability-assessment / discovery-review) be loaded when required?
8. Rules and Knowledge accessibility — can project Rules/Knowledge under `.agents/` be reached as applicable?
9. Functional execution evidence — is there evidence the loaded Skill guidance can be followed for a read-only verification task? Do not invent coverage.

Rules for this session:
- Do not create, install, update, remove, or overwrite Skills or other project files.
- Do not commit or push.
- Do not modify the Global Management Skill.
- Distinguish clearly: Global static Verify (checksum/inventory outside agents) ≠ this Project Agent Runtime verification.
- Prefer UNVERIFIED over speculative PASS when evidence is incomplete.
