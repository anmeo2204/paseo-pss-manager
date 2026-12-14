import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  managementPrompt,
  projectActionTitles,
  projectActions,
  promptTemplates,
  scanToolsPrompt,
  verifyProjectSkillsPrompt,
} from "../shared/prompts";

const promptsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts");

describe("project prompts", () => {
  it("manage.md matches shared management prompt", () => {
    const fromFile = readFileSync(join(promptsDir, "manage.md"), "utf8").replace(/\r\n/g, "\n").trimEnd();
    assert.equal(fromFile, managementPrompt);
    assert.match(fromFile, /manage-project-skills/);
    assert.match(fromFile, /PSS Core/);
  });

  it("verify-project-skills.md matches shared verification prompt", () => {
    const fromFile = readFileSync(join(promptsDir, "verify-project-skills.md"), "utf8")
      .replace(/\r\n/g, "\n")
      .trimEnd();
    assert.equal(fromFile, verifyProjectSkillsPrompt);
  });

  it("scan-tools.md matches shared scan prompt", () => {
    const fromFile = readFileSync(join(promptsDir, "scan-tools.md"), "utf8").replace(/\r\n/g, "\n").trimEnd();
    assert.equal(fromFile, scanToolsPrompt);
  });

  it("scan prompt delegates to Core section, stays read-only and ends with approval", () => {
    assert.match(scanToolsPrompt, /manage-project-skills/);
    assert.match(scanToolsPrompt, /references\/capability-assessment\.md/);
    assert.match(scanToolsPrompt, /Công cụ và skill ngoài `\.agents\/`/);
    assert.match(scanToolsPrompt, /older than PSS v1\.1\.0\), report that and stop/);
    assert.match(scanToolsPrompt, /read-only/i);
    assert.match(scanToolsPrompt, /only with `command -v`/);
    assert.match(scanToolsPrompt, /Do not run `--help`/);
    assert.match(scanToolsPrompt, /Do not open secrets files such as `\.env`/);
    assert.match(scanToolsPrompt, /Record every global path you scanned/);
    assert.match(scanToolsPrompt, /verified, hypothesis, or unverified/);
    assert.match(scanToolsPrompt, /report it as a conflict and do not follow it/);
    assert.match(scanToolsPrompt, /End with an approval question that lists each proposed operation and its target path, then stop/);
  });

  it("keeps manage initial analysis read-only and requires approval before writes", () => {
    assert.match(managementPrompt, /Initial scan and analysis must stay read-only/i);
    assert.match(managementPrompt, /Wait for explicit approval/);
    assert.match(managementPrompt, /Do not automatically install, update, remove, or overwrite/i);
  });

  it("verification prompt is read-only and distinguishes verdicts and discovery rules", () => {
    assert.match(verifyProjectSkillsPrompt, /read-only Agent Runtime verification/i);
    assert.match(verifyProjectSkillsPrompt, /PASS, PARTIAL, FAIL, UNVERIFIED, NOT APPLICABLE/);
    assert.match(verifyProjectSkillsPrompt, /Zero Project Skills is a valid inventory result/i);
    assert.match(verifyProjectSkillsPrompt, /never claim PASS from explicit file reads alone/i);
    assert.match(verifyProjectSkillsPrompt, /Explicit reading is not proof of automatic selection/i);
    assert.match(verifyProjectSkillsPrompt, /Do not create, install, update, remove, or overwrite/i);
    assert.match(verifyProjectSkillsPrompt, /Global static Verify.*≠ this Project Agent Runtime verification/s);
    assert.match(verifyProjectSkillsPrompt, /filesystem inventory PASS ≠ native catalog discovery PASS/);
    assert.match(verifyProjectSkillsPrompt, /Score \*\*Global\*\* and \*\*Project\*\* separately/);
    assert.match(verifyProjectSkillsPrompt, /frontmatter `paths:`/);
    assert.match(verifyProjectSkillsPrompt, /documented Core limitation/);
    assert.doesNotMatch(verifyProjectSkillsPrompt, /Wait for explicit approval before installing/i);
  });

  it("exports manage, verify-project-skills and scan-tools actions", () => {
    assert.deepEqual([...projectActions], ["manage", "verify-project-skills", "scan-tools"]);
    assert.equal(projectActionTitles["scan-tools"], "PSS — Scan Tools & External Skills");
    assert.equal(promptTemplates["scan-tools"], scanToolsPrompt);
    assert.match(projectActionTitles.manage, /Manage Project Skills/);
    assert.match(projectActionTitles["verify-project-skills"], /Verify Project Skills/);
    assert.equal(promptTemplates.manage, managementPrompt);
    assert.equal(promptTemplates["verify-project-skills"], verifyProjectSkillsPrompt);
  });
});
