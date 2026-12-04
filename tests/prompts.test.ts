import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { MANAGEMENT_ACTION, MANAGEMENT_SESSION_TITLE, managementPrompt } from "../shared/prompts";

const promptsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts");

describe("unified management prompt", () => {
  it("manage.md matches shared/prompts.ts", () => {
    const fromFile = readFileSync(join(promptsDir, "manage.md"), "utf8").replace(/\r\n/g, "\n").trimEnd();
    assert.equal(fromFile, managementPrompt);
    assert.match(fromFile, /manage-project-skills/);
    assert.match(fromFile, /PSS Core/);
  });

  it("keeps initial analysis read-only and requires approval before writes", () => {
    assert.match(managementPrompt, /Initial scan and analysis must stay read-only/i);
    assert.match(managementPrompt, /Wait for explicit approval/);
    assert.match(managementPrompt, /Do not automatically install, update, remove, or overwrite/i);
    assert.match(managementPrompt, /report uncertainty/i);
  });

  it("exports a single manage action identity", () => {
    assert.equal(MANAGEMENT_ACTION, "manage");
    assert.match(MANAGEMENT_SESSION_TITLE, /Manage Project Skills/);
  });
});
