import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { projectActions, promptTemplates } from "../shared/prompts";

const promptsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts");

describe("prompt templates", () => {
  for (const action of projectActions) {
    it(`${action}.md matches shared/prompts.ts`, () => {
      const fromFile = readFileSync(join(promptsDir, `${action}.md`), "utf8").replace(/\r\n/g, "\n").trimEnd();
      assert.equal(fromFile, promptTemplates[action]);
      assert.match(fromFile, /manage-project-skills/);
      assert.match(fromFile, /PSS Core/);
    });
  }

  it("marks scan and verify as read-only", () => {
    assert.match(promptTemplates.scan, /Do not modify any files/);
    assert.match(promptTemplates.verify, /Do not modify any files/);
  });

  it("requires approval before writes for setup and update", () => {
    assert.match(promptTemplates.setup, /Request explicit approval/);
    assert.match(promptTemplates.update, /Request explicit approval/);
  });
});
