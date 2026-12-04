export const projectActions = ["scan", "setup", "verify", "update"] as const;
export type ProjectAction = (typeof projectActions)[number];

export const projectActionTitles: Record<ProjectAction, string> = {
  scan: "PSS — Scan Project",
  setup: "PSS — Setup",
  verify: "PSS — Verify",
  update: "PSS — Update",
};

/** Prompt bodies kept in sync with prompts/*.md (enforced by tests). */
export const promptTemplates: Record<ProjectAction, string> = {
  scan: `Follow PSS Core and the global management skill \`manage-project-skills\`.

Task: Scan Project (read-only).

1. Confirm the project root for this session.
2. Inspect technologies, existing AI configuration, and \`.agents/\` if present.
3. Inventory Skills under \`.agents/skills/\` safely (frontmatter only unless deeper reading is needed).
4. Recommend relevant Skills for confirmed gaps. Do not invent coverage.
5. Do not modify any files. Do not commit or push.`,
  setup: `Follow PSS Core and the global management skill \`manage-project-skills\`.

Task: Setup PSS.

1. Confirm the project root for this session.
2. Inspect the current workspace and propose the PSS setup for this project.
3. Recommend relevant Skills for confirmed gaps.
4. Request explicit approval before creating or modifying existing project files.
5. Apply only approved changes. Preserve unrelated customizations.
6. Verify the result after approved writes.
7. Do not commit or push unless the user explicitly asks.`,
  verify: `Follow PSS Core and the global management skill \`manage-project-skills\`.

Task: Verify PSS (read-only).

1. Confirm the project root for this session.
2. Check PSS structure, Skills, Rules, Knowledge, and relevant configuration.
3. Report findings, risks, and recommended fixes with evidence.
4. Do not modify any files. Do not claim runtime provider verification from static checks alone.
5. Do not commit or push.`,
  update: `Follow PSS Core and the global management skill \`manage-project-skills\`.

Task: Update PSS.

1. Confirm the project root for this session.
2. Review existing PSS resources and identify necessary updates.
3. Preserve project customizations. Prefer additive, reviewed changes.
4. Request explicit approval before applying changes.
5. Apply only approved changes, then verify them.
6. Do not commit or push unless the user explicitly asks.`,
};
