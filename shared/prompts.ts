/** Project session actions launched from the plugin UI. */
export const projectActions = ["manage", "verify-project-skills"] as const;
export type ProjectAction = (typeof projectActions)[number];

export const projectActionTitles: Record<ProjectAction, string> = {
  manage: "PSS — Manage Project Skills",
  "verify-project-skills": "PSS — Verify Project Skills",
};

/**
 * Unified management prompt — kept in sync with prompts/manage.md (enforced by tests).
 * Initial work in the session is read-only until the user explicitly approves changes.
 */
export const managementPrompt = `Follow PSS Core contracts and the installed global management skill \`manage-project-skills\`. Discover and follow that Skill before recommending or changing Project Skills.

Task: Manage Project Skills (unified session).

1. Confirm the project root for this session.
2. Inspect the current project and technology stack (read-only).
3. Determine the current PSS workspace state and inventory installed Skills under \`.agents/skills/\` safely (frontmatter only unless deeper reading is needed).
4. Identify missing, outdated, unnecessary, customized, or conflicting Skills. When Skill provenance or revision cannot be established, report uncertainty — do not assume an update is safe.
5. Present recommendations and available options in this same Session.
6. Discuss and refine recommendations with the user.
7. Wait for explicit approval before installing, updating, removing, or overwriting any Skills or other project files.
8. Apply only approved changes. Preserve unrelated customizations.
9. Verify the resulting project state after approved writes.
10. Report results and remaining issues.

Initial scan and analysis must stay read-only. Do not automatically install, update, remove, or overwrite Skills before approval. Do not commit or push unless the user explicitly asks.`;

/**
 * Read-only project verification prompt — kept in sync with prompts/verify-project-skills.md.
 * This is Agent Runtime verification, not Global static checksum Verify.
 */
export const verifyProjectSkillsPrompt = `Follow PSS Core contracts. Prefer the installed global management skill \`manage-project-skills\` when available, but this session is verification-only.

Task: Verify Project Skills (read-only Agent Runtime verification).

Produce a structured report. For each check below use exactly one of: PASS, PARTIAL, FAIL, UNVERIFIED, NOT APPLICABLE. Include brief evidence.

Checks:
1. Project workspace validity — is this a usable project root for PSS (e.g. expected layout / AGENTS.md / \`.agents\` contract as applicable)?
2. Global Management Skill availability — is \`manage-project-skills\` available to this agent (global and/or project scope)? Do not treat Global static checksum results from outside this session as proof.
3. Project Skill inventory — list Skills under \`.agents/skills/\` (frontmatter/metadata), including whether each Skill declares optional \`paths\` (or equivalent path-scoping) in frontmatter. Zero Project Skills is a valid inventory result; do **not** classify an empty inventory as native discovery failure by itself.
4. Native discovery — did the agent/runtime expose Skills through its native catalog/discovery mechanism without being handed explicit filesystem paths? Score **Global** and **Project** separately when they differ (e.g. Global PRESENT + Project ABSENT → PARTIAL, not a single undifferentiated FAIL). If you only learned about Skills by opening paths you chose or were given, mark native discovery UNVERIFIED or FAIL as appropriate — never claim PASS from explicit file reads alone.
   - On **Cursor** Agent Runtime (CLI/ACP surfaces measured in PSS Core): Project Skills **without** \`paths\` are expected in the native catalog when present on disk under \`.agents/skills/\`. Project Skills **with** frontmatter \`paths:\` may be **ABSENT** from \`<agent_skills>\` even though inventory PASS — that is a documented Core limitation, not proof that install/lock failed. Do not recommend \`.cursor/skills\` mapping only to “fix” path-scoped absence. Cite provider, agent version, and whether listed Project Skills are path-scoped.
   - Unscoped Project Skills missing from the native catalog while present on disk remain a discovery FAIL (or PARTIAL if only some are missing).
5. Skill selection — was a Skill selected automatically by the runtime for this task, or only after explicit user/path instruction? Explicit reading is not proof of automatic selection. On Cursor, do not require selection PASS for inventories that are **only** path-scoped Project Skills when native catalog omission matches the Core \`paths\` limitation; mark PARTIAL or NOT APPLICABLE with that evidence instead of treating it as a PSS pipeline defect.
6. Skill loading — could the entry Skill body be loaded when required?
7. Reference loading — could progressive references (for example capability-assessment / discovery-review) be loaded when required?
8. Rules and Knowledge accessibility — can project Rules/Knowledge under \`.agents/\` be reached as applicable?
9. Functional execution evidence — is there evidence the loaded Skill guidance can be followed for a read-only verification task? Do not invent coverage.

Rules for this session:
- Do not create, install, update, remove, or overwrite Skills or other project files.
- Do not commit or push.
- Do not modify the Global Management Skill.
- Distinguish clearly: Global static Verify (checksum/inventory outside agents) ≠ this Project Agent Runtime verification.
- Distinguish clearly: filesystem inventory PASS ≠ native catalog discovery PASS.
- Prefer UNVERIFIED over speculative PASS when evidence is incomplete.`;

export const promptTemplates: Record<ProjectAction, string> = {
  manage: managementPrompt,
  "verify-project-skills": verifyProjectSkillsPrompt,
};

/** @deprecated Use projectActionTitles.manage — kept for older imports during transition. */
export const MANAGEMENT_SESSION_TITLE = projectActionTitles.manage;
/** @deprecated Use "manage" ProjectAction. */
export const MANAGEMENT_ACTION = "manage" as const;
