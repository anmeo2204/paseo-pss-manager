import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { PSS_SKILL_ID } from "../shared/pss-pin";
import { sha256Text } from "../server/hash";
import {
  createDefaultDeps,
  installGlobal,
  readGlobalStatus,
  updateGlobal,
  verifyGlobal,
  type GlobalDeps,
  type PinFile,
} from "../server/global-pss";
import type { GlobalLayout } from "../server/paths";

async function makeLayout(): Promise<{ layout: GlobalLayout; root: string }> {
  const root = await mkdtemp(join(tmpdir(), "pss-manager-test-"));
  const layout: GlobalLayout = {
    home: root,
    agentsSkillsDir: join(root, ".agents", "skills"),
    targetDir: join(root, ".agents", "skills", PSS_SKILL_ID),
    stagingRoot: join(root, "staging"),
    backupRoot: join(root, "backups"),
  };
  return { layout, root };
}

function testPin(files: Record<string, string>): PinFile[] {
  return Object.entries(files).map(([relativePath, content]) => ({
    relativePath,
    sha256: sha256Text(content),
  }));
}

async function materialize(workRoot: string, files: Record<string, string>): Promise<string> {
  const staged = join(workRoot, "staged", PSS_SKILL_ID);
  for (const [relative, content] of Object.entries(files)) {
    const full = join(staged, relative);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  }
  return staged;
}

function fixtureDeps(layout: GlobalLayout, files: Record<string, string>, pinFiles: PinFile[]): GlobalDeps {
  const base = createDefaultDeps(layout);
  return {
    ...base,
    pinFiles,
    materializePinnedSkill: (workRoot) => materialize(workRoot, files),
    execCommand: async () => {
      throw new Error("git should not run in fixture tests");
    },
  };
}

describe("global PSS contracts", () => {
  it("verify is read-only for a missing install", async () => {
    const { layout, root } = await makeLayout();
    try {
      const result = await verifyGlobal(createDefaultDeps(layout));
      assert.equal(result.ok, false);
      assert.equal(result.status?.status, "missing");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("installs pinned files and refuses overwrite of divergent trees", async () => {
    const { layout, root } = await makeLayout();
    const files = {
      "SKILL.md": "# test skill\n",
      "references/discovery-review.md": "# test discovery\n",
    };
    const pinFiles = testPin(files);
    try {
      const deps = fixtureDeps(layout, files, pinFiles);
      const installed = await installGlobal(deps, true);
      assert.equal(installed.ok, true);
      assert.equal(installed.status?.status, "installed");
      if (installed.status?.status === "installed") assert.equal(installed.status.matchesPin, true);

      const again = await installGlobal(deps, true);
      assert.equal(again.ok, true);
      assert.match(again.message, /Already installed/);

      await writeFile(join(layout.targetDir, "SKILL.md"), "tampered\n");
      const refused = await installGlobal(deps, true);
      assert.equal(refused.ok, false);
      assert.match(refused.message, /refused|exists|conflict|Update/i);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("update snapshots then replaces mismatched content", async () => {
    const { layout, root } = await makeLayout();
    const files = {
      "SKILL.md": "# test skill\n",
      "references/discovery-review.md": "# test discovery\n",
    };
    const pinFiles = testPin(files);
    try {
      const deps = fixtureDeps(layout, files, pinFiles);
      assert.equal((await installGlobal(deps, true)).ok, true);

      const nextFiles = {
        "SKILL.md": "# next skill\n",
        "references/discovery-review.md": "# next discovery\n",
      };
      const nextPin = testPin(nextFiles);
      const updated = await updateGlobal(
        {
          ...deps,
          pinFiles: nextPin,
          materializePinnedSkill: (workRoot) => materialize(workRoot, nextFiles),
        },
        true,
      );
      assert.equal(updated.ok, true);
      assert.ok(updated.backupPath);
      assert.equal(await readFile(join(layout.targetDir, "SKILL.md"), "utf8"), nextFiles["SKILL.md"]);
      const backupSkill = await readFile(join(updated.backupPath!, PSS_SKILL_ID, "SKILL.md"), "utf8");
      assert.equal(backupSkill, files["SKILL.md"]);

      const status = await readGlobalStatus({ ...deps, pinFiles: nextPin });
      assert.equal(status.status, "installed");
      if (status.status === "installed") {
        assert.equal(status.matchesPin, true);
        assert.equal(status.localEditsDetected, false);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("update refuses inventory conflicts", async () => {
    const { layout, root } = await makeLayout();
    try {
      await mkdir(join(layout.targetDir, "references"), { recursive: true });
      await writeFile(join(layout.targetDir, "SKILL.md"), "a\n");
      await writeFile(join(layout.targetDir, "references", "discovery-review.md"), "b\n");
      await writeFile(join(layout.targetDir, "extra.md"), "nope\n");
      const result = await updateGlobal(createDefaultDeps(layout), true);
      assert.equal(result.ok, false);
      assert.match(result.message, /conflict/i);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
