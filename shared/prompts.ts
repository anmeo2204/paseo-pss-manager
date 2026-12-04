/** Single project-management session title and prompt (M3). */
export const MANAGEMENT_SESSION_TITLE = "PSS — Manage Project Skills";

export const MANAGEMENT_ACTION = "manage" as const;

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
