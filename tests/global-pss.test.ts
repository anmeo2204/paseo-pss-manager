import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { PSS_SKILL_ID, type PinFile } from "../shared/pss-pin";
import { sha256Text } from "../server/hash";
import {
  createDefaultDeps,
  installGlobal,
  readGlobalStatus,
  resetGlobalMutationLockForTests,
  updateGlobal,
  verifyGlobal,
  type GlobalDeps,
  type KnownRevision,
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

function revisionsFor(pinFiles: PinFile[], extras: KnownRevision[] = []): KnownRevision[] {
  return [
    { id: "current-pin", commit: "c".repeat(40), label: "Current pin", files: pinFiles },
    ...extras,
  ];
}

function fixtureDeps(
  layout: GlobalLayout,
  files: Record<string, string>,
  pinFiles: PinFile[],
  extras: KnownRevision[] = [],
): GlobalDeps {
  const base = createDefaultDeps(layout);
  return {
    ...base,
    pinFiles,
    knownRevisions: revisionsFor(pinFiles, extras),
    materializePinnedSkill: (workRoot) => materialize(workRoot, files),
    execCommand: async () => {
      throw new Error("git should not run in fixture tests");
    },
  };
}

describe("global PSS contracts", () => {
  it("verify is read-only for a missing install", async () => {
    resetGlobalMutationLockForTests();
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
    resetGlobalMutationLockForTests();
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

  it("update syncs from a known revision and blocks unknown local content", async () => {
    resetGlobalMutationLockForTests();
    const { layout, root } = await makeLayout();
    const oldFiles = {
      "SKILL.md": "# old skill\n",
      "references/discovery-review.md": "# old discovery\n",
    };
    const nextFiles = {
      "SKILL.md": "# next skill\n",
      "references/discovery-review.md": "# next discovery\n",
    };
    const oldPin = testPin(oldFiles);
    const nextPin = testPin(nextFiles);
    try {
      const installDeps = fixtureDeps(layout, oldFiles, oldPin);
      assert.equal((await installGlobal(installDeps, true)).ok, true);

      const unknown = await updateGlobal(
        {
          ...installDeps,
          pinFiles: nextPin,
          knownRevisions: revisionsFor(nextPin),
          materializePinnedSkill: (workRoot) => materialize(workRoot, nextFiles),
        },
        true,
      );
      assert.equal(unknown.ok, false);
      assert.match(unknown.message, /local\/custom|known PSS Global revision/i);

      const knownOld: KnownRevision = {
        id: "old",
        commit: "a".repeat(40),
        label: "Old known",
        files: oldPin,
      };
      const updated = await updateGlobal(
        {
          ...installDeps,
          pinFiles: nextPin,
          knownRevisions: revisionsFor(nextPin, [knownOld]),
          materializePinnedSkill: (workRoot) => materialize(workRoot, nextFiles),
        },
        true,
      );
      assert.equal(updated.ok, true);
      assert.ok(updated.backupPath);
      assert.equal(await readFile(join(layout.targetDir, "SKILL.md"), "utf8"), nextFiles["SKILL.md"]);
      const backupSkill = await readFile(join(updated.backupPath!, PSS_SKILL_ID, "SKILL.md"), "utf8");
      assert.equal(backupSkill, oldFiles["SKILL.md"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("detects symlinks and unexpected entries without modifying files", async () => {
    resetGlobalMutationLockForTests();
    const { layout, root } = await makeLayout();
    try {
      await mkdir(join(layout.targetDir, "references"), { recursive: true });
      await writeFile(join(layout.targetDir, "SKILL.md"), "a\n");
      await writeFile(join(layout.targetDir, "references", "discovery-review.md"), "b\n");
      await writeFile(join(layout.targetDir, "extra.md"), "nope\n");
      const before = await readFile(join(layout.targetDir, "SKILL.md"), "utf8");
      const conflict = await updateGlobal(createDefaultDeps(layout), true);
      assert.equal(conflict.ok, false);
      assert.match(conflict.message, /conflict/i);
      assert.equal(await readFile(join(layout.targetDir, "SKILL.md"), "utf8"), before);

      await rm(join(layout.targetDir, "extra.md"));
      await rm(join(layout.targetDir, "SKILL.md"));
      await symlink("/tmp/elsewhere", join(layout.targetDir, "SKILL.md"));
      const symlinkStatus = await readGlobalStatus(createDefaultDeps(layout));
      assert.equal(symlinkStatus.status, "conflict");
      if (symlinkStatus.status === "conflict") {
        assert.ok(symlinkStatus.details.some((detail) => detail.startsWith("symlink:SKILL.md")));
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("restores previous install when post-check fails and preserves backup", async () => {
    resetGlobalMutationLockForTests();
    const { layout, root } = await makeLayout();
    const oldFiles = {
      "SKILL.md": "# old skill\n",
      "references/discovery-review.md": "# old discovery\n",
    };
    const badFiles = {
      "SKILL.md": "# bad skill\n",
      "references/discovery-review.md": "# bad discovery\n",
    };
    const oldPin = testPin(oldFiles);
    const nextPin = testPin({
      "SKILL.md": "# next skill\n",
      "references/discovery-review.md": "# next discovery\n",
    });
    try {
      const installDeps = fixtureDeps(layout, oldFiles, oldPin);
      assert.equal((await installGlobal(installDeps, true)).ok, true);
      const knownOld: KnownRevision = {
        id: "old",
        commit: "a".repeat(40),
        label: "Old known",
        files: oldPin,
      };
      const failed = await updateGlobal(
        {
          ...installDeps,
          pinFiles: nextPin,
          knownRevisions: revisionsFor(nextPin, [knownOld]),
          materializePinnedSkill: (workRoot) => materialize(workRoot, badFiles),
        },
        true,
      );
      assert.equal(failed.ok, false);
      if (failed.ok) throw new Error("expected failure");
      assert.equal(failed.restored, true);
      assert.ok(failed.backupPath);
      assert.equal(await readFile(join(layout.targetDir, "SKILL.md"), "utf8"), oldFiles["SKILL.md"]);
      assert.equal(
        await readFile(join(failed.backupPath, PSS_SKILL_ID, "SKILL.md"), "utf8"),
        oldFiles["SKILL.md"],
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("refuses update when target is edited during staging", async () => {
    resetGlobalMutationLockForTests();
    const { layout, root } = await makeLayout();
    const oldFiles = {
      "SKILL.md": "# old skill\n",
      "references/discovery-review.md": "# old discovery\n",
    };
    const nextFiles = {
      "SKILL.md": "# next skill\n",
      "references/discovery-review.md": "# next discovery\n",
    };
    const oldPin = testPin(oldFiles);
    const nextPin = testPin(nextFiles);
    try {
      const installDeps = fixtureDeps(layout, oldFiles, oldPin);
      assert.equal((await installGlobal(installDeps, true)).ok, true);
      const knownOld: KnownRevision = {
        id: "old",
        commit: "a".repeat(40),
        label: "Old known",
        files: oldPin,
      };
      const refused = await updateGlobal(
        {
          ...installDeps,
          pinFiles: nextPin,
          knownRevisions: revisionsFor(nextPin, [knownOld]),
          materializePinnedSkill: async (workRoot) => {
            await writeFile(join(layout.targetDir, "SKILL.md"), "external edit during staging\n");
            return materialize(workRoot, nextFiles);
          },
        },
        true,
      );
      assert.equal(refused.ok, false);
      assert.match(refused.message, /revalidation|during staging/i);
      assert.equal(await readFile(join(layout.targetDir, "SKILL.md"), "utf8"), "external edit during staging\n");
      assert.equal(
        await readFile(join(layout.targetDir, "references", "discovery-review.md"), "utf8"),
        oldFiles["references/discovery-review.md"],
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("treats exact two-file known revision as update-eligible for three-file pin", async () => {
    resetGlobalMutationLockForTests();
    const { layout, root } = await makeLayout();
    const twoFiles = {
      "SKILL.md": "# v100 skill\n",
      "references/discovery-review.md": "# v100 discovery\n",
    };
    const threeFiles = {
      ...twoFiles,
      "references/capability-assessment.md": "# v101 capability\n",
    };
    const twoPin = testPin(twoFiles);
    const threePin = testPin(threeFiles);
    try {
      const installDeps = fixtureDeps(layout, twoFiles, twoPin);
      assert.equal((await installGlobal(installDeps, true)).ok, true);

      const knownV100: KnownRevision = {
        id: "v1.0.0-fixture",
        commit: "b".repeat(40),
        label: "Fixture v1.0.0",
        files: twoPin,
      };
      const migratedDeps = {
        ...installDeps,
        pinFiles: threePin,
        knownRevisions: revisionsFor(threePin, [knownV100]),
        materializePinnedSkill: (workRoot: string) => materialize(workRoot, threeFiles),
      };

      const status = await readGlobalStatus(migratedDeps);
      assert.equal(status.status, "installed");
      if (status.status === "installed") {
        assert.equal(status.matchesPin, false);
        assert.equal(status.updateEligible, true);
        assert.equal(status.matchedKnownRevision, "v1.0.0-fixture");
        assert.equal(status.localEditsDetected, false);
      }

      const updated = await updateGlobal(migratedDeps, true);
      assert.equal(updated.ok, true);
      assert.ok(updated.backupPath);
      if (updated.status?.status === "installed") {
        assert.equal(updated.status.matchesPin, true);
        assert.equal(updated.status.updateEligible, false);
      }
      assert.equal(await readFile(join(layout.targetDir, "references", "capability-assessment.md"), "utf8"), threeFiles["references/capability-assessment.md"]);

      const again = await updateGlobal(migratedDeps, true);
      assert.equal(again.ok, true);
      assert.match(again.message, /Already at pinned/i);

      const verify = await verifyGlobal(migratedDeps);
      assert.equal(verify.ok, true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects concurrent Global mutations", async () => {
    resetGlobalMutationLockForTests();
    const { layout, root } = await makeLayout();
    const files = {
      "SKILL.md": "# test skill\n",
      "references/discovery-review.md": "# test discovery\n",
    };
    const pinFiles = testPin(files);
    try {
      const deps = fixtureDeps(layout, files, pinFiles);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const slow = {
        ...deps,
        materializePinnedSkill: async (workRoot: string) => {
          await gate;
          return materialize(workRoot, files);
        },
      };
      const first = installGlobal(slow, true);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const second = await installGlobal(deps, true);
      assert.equal(second.ok, false);
      assert.match(second.message, /already running/i);
      release();
      const finished = await first;
      assert.equal(finished.ok, true);
    } finally {
      resetGlobalMutationLockForTests();
      await rm(root, { recursive: true, force: true });
    }
  });
});
