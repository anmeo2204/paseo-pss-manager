import { execFile } from "node:child_process";
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readlink,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import {
  allowedGlobalRelativePaths,
  matchKnownRevision,
  PSS_COMMIT,
  PSS_GLOBAL_FILES,
  PSS_KNOWN_REVISIONS,
  PSS_RELEASE,
  PSS_REPO_URL,
  PSS_SKILL_ID,
  type PinFile,
} from "../shared/pss-pin";
import type { GlobalStatus } from "../shared/rpc";
import { sha256File } from "./hash";
import { defaultGlobalLayout, type GlobalLayout } from "./paths";

const execFileAsync = promisify(execFile);

export type ExecResult = { stdout: string; stderr: string };

export type KnownRevision = {
  id: string;
  commit: string;
  label: string;
  files: readonly PinFile[];
};

export type GlobalDeps = {
  layout: GlobalLayout;
  execCommand: (command: string, args: string[], options?: { cwd?: string; timeout?: number }) => Promise<ExecResult>;
  now: () => number;
  pinFiles: readonly PinFile[];
  knownRevisions: readonly KnownRevision[];
  /** Returns a staged skill directory containing exactly pinFiles. */
  materializePinnedSkill: (workRoot: string) => Promise<string>;
};

let globalMutationLocked = false;

export function resetGlobalMutationLockForTests(): void {
  globalMutationLocked = false;
}

async function withGlobalMutationLock<T>(
  action: "install" | "update" | "verify",
  run: () => Promise<T>,
): Promise<T | { ok: false; action: typeof action; status: null; backupPath: null; restored: false; message: string }> {
  if (globalMutationLocked) {
    return {
      ok: false,
      action,
      status: null,
      backupPath: null,
      restored: false,
      message: "Another Global PSS operation is already running on this host.",
    };
  }
  globalMutationLocked = true;
  try {
    return await run();
  } finally {
    globalMutationLocked = false;
  }
}

async function defaultMaterializePinnedSkill(
  deps: Pick<GlobalDeps, "execCommand" | "pinFiles">,
  workRoot: string,
): Promise<string> {
  const repoDir = join(workRoot, "repo");
  await mkdir(repoDir, { recursive: true });
  await deps.execCommand("git", ["init"], { cwd: repoDir });
  await deps.execCommand("git", ["remote", "add", "origin", PSS_REPO_URL], { cwd: repoDir });
  await deps.execCommand("git", ["fetch", "--depth", "1", "origin", PSS_COMMIT], {
    cwd: repoDir,
    timeout: 180_000,
  });
  await deps.execCommand("git", ["checkout", "--force", "FETCH_HEAD"], { cwd: repoDir });
  const { stdout } = await deps.execCommand("git", ["rev-parse", "HEAD"], { cwd: repoDir });
  const head = stdout.trim();
  if (head !== PSS_COMMIT) {
    throw new Error(`Fetched revision ${head} does not match pinned commit ${PSS_COMMIT}.`);
  }

  const sourceRoot = join(repoDir, ".agents", "skills", PSS_SKILL_ID);
  const staged = join(workRoot, "staged", PSS_SKILL_ID);
  await mkdir(dirname(staged), { recursive: true });
  await rm(staged, { recursive: true, force: true });
  await mkdir(staged, { recursive: true });

  for (const file of deps.pinFiles) {
    const from = join(sourceRoot, file.relativePath);
    const to = join(staged, file.relativePath);
    await mkdir(dirname(to), { recursive: true });
    await cp(from, to);
    const hash = await sha256File(to);
    if (hash !== file.sha256) {
      throw new Error(`Staged ${file.relativePath} hash ${hash} does not match pin ${file.sha256}.`);
    }
  }

  const inventory = await inspectTree(
    staged,
    new Set(deps.pinFiles.map((file) => file.relativePath)),
    { requireAllAllowedFiles: true },
  );
  if (inventory.details.length > 0) {
    throw new Error(`Staged inventory conflict: ${inventory.details.join("; ")}`);
  }
  return staged;
}

export function createDefaultDeps(layout = defaultGlobalLayout()): GlobalDeps {
  const deps: GlobalDeps = {
    layout,
    execCommand: async (command, args, options) => {
      const result = await execFileAsync(command, args, {
        cwd: options?.cwd,
        timeout: options?.timeout ?? 120_000,
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
      });
      return { stdout: String(result.stdout), stderr: String(result.stderr) };
    },
    now: () => Date.now(),
    pinFiles: PSS_GLOBAL_FILES,
    knownRevisions: PSS_KNOWN_REVISIONS,
    materializePinnedSkill: async (workRoot) => defaultMaterializePinnedSkill(deps, workRoot),
  };
  return deps;
}

function pin() {
  return {
    release: PSS_RELEASE,
    commit: PSS_COMMIT,
    repoUrl: PSS_REPO_URL,
    skillId: PSS_SKILL_ID,
  } as const;
}

async function pathKind(path: string): Promise<"missing" | "dir" | "file" | "symlink" | "other"> {
  try {
    const info = await lstat(path);
    if (info.isSymbolicLink()) return "symlink";
    if (info.isDirectory()) return "dir";
    if (info.isFile()) return "file";
    return "other";
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "missing";
    throw error;
  }
}

async function collectParentConflicts(layout: GlobalLayout): Promise<string[]> {
  const details: string[] = [];
  for (const path of [layout.home, join(layout.home, ".agents"), layout.agentsSkillsDir]) {
    const kind = await pathKind(path);
    if (kind === "symlink") {
      const link = await readlink(path).catch(() => "(unreadable)");
      details.push(`symlink-parent:${path} -> ${link}`);
    } else if (kind === "other") {
      details.push(`unsupported-parent:${path}`);
    } else if (kind === "file") {
      details.push(`file-parent:${path}`);
    }
  }
  return details;
}

/**
 * Inventory a skill tree.
 * - `allowedFiles`: paths that may appear as regular files (pin ∪ known revisions for status).
 * - `requireAllAllowedFiles`: when true (staging/pin materialize), missing allowed files are conflicts.
 *   When false (status), an older known revision with fewer files than the pin is not a conflict.
 */
async function inspectTree(
  root: string,
  allowedFiles: ReadonlySet<string>,
  options: { requireAllAllowedFiles: boolean },
): Promise<{ details: string[]; actualHashes: Map<string, string> }> {
  const details: string[] = [];
  const actualHashes = new Map<string, string>();
  const expectedFiles = allowedFiles;
  const expectedDirs = new Set<string>();
  for (const file of expectedFiles) {
    const parts = file.split("/");
    for (let index = 1; index < parts.length; index += 1) {
      expectedDirs.add(parts.slice(0, index).join("/"));
    }
  }

  async function walk(dir: string, prefix: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      const kind = await pathKind(full);
      if (kind === "symlink") {
        const link = await readlink(full).catch(() => "(unreadable)");
        details.push(`symlink:${relative} -> ${link}`);
        continue;
      }
      if (kind === "other") {
        details.push(`unsupported:${relative}`);
        continue;
      }
      if (kind === "dir") {
        if (!expectedDirs.has(relative)) details.push(`unexpected-dir:${relative}`);
        await walk(full, relative);
        continue;
      }
      if (kind === "file") {
        if (!expectedFiles.has(relative)) {
          details.push(`unexpected-file:${relative}`);
          continue;
        }
        actualHashes.set(relative, await sha256File(full));
        continue;
      }
      details.push(`unsupported:${relative}`);
    }
  }

  await walk(root, "");
  if (options.requireAllAllowedFiles) {
    for (const expected of expectedFiles) {
      if (!actualHashes.has(expected)) details.push(`missing:${expected}`);
    }
  }
  return { details: details.sort(), actualHashes };
}

async function fileChecks(actualHashes: Map<string, string>, pinFiles: readonly PinFile[]) {
  return pinFiles.map((expected) => {
    const actualSha256 = actualHashes.get(expected.relativePath) ?? null;
    return {
      relativePath: expected.relativePath,
      expectedSha256: expected.sha256,
      actualSha256,
      matches: actualSha256 === expected.sha256,
    };
  });
}

export async function readGlobalStatus(deps: GlobalDeps): Promise<GlobalStatus> {
  const targetPath = deps.layout.targetDir;
  const parentConflicts = await collectParentConflicts(deps.layout);
  if (parentConflicts.length > 0) {
    return {
      status: "conflict",
      pin: pin(),
      targetPath,
      message: "Parent path conflict: Global install requires real directories (no symlinks).",
      details: parentConflicts,
    };
  }

  const kind = await pathKind(targetPath);
  if (kind === "missing") {
    return {
      status: "missing",
      pin: pin(),
      targetPath,
      message: "Global Management Skill is not installed at ~/.agents/skills/manage-project-skills.",
    };
  }
  if (kind === "symlink") {
    const link = await readlink(targetPath).catch(() => "(unreadable)");
    return {
      status: "conflict",
      pin: pin(),
      targetPath,
      message: "Target path is a symlink; shared install requires a real directory.",
      details: [`symlink -> ${link}`],
    };
  }
  if (kind !== "dir") {
    return {
      status: "conflict",
      pin: pin(),
      targetPath,
      message: "Target path exists but is not a directory.",
      details: [`kind=${kind}`],
    };
  }

  const allowed = allowedGlobalRelativePaths(deps.pinFiles, deps.knownRevisions);
  const inventory = await inspectTree(targetPath, allowed, { requireAllAllowedFiles: false });
  if (inventory.details.length > 0) {
    return {
      status: "conflict",
      pin: pin(),
      targetPath,
      message: "Installed tree has unsupported or unexpected filesystem entries.",
      details: inventory.details,
    };
  }

  const files = await fileChecks(inventory.actualHashes, deps.pinFiles);
  const matchesPin =
    inventory.actualHashes.size === deps.pinFiles.length && files.every((file) => file.matches);
  const known = matchKnownRevision(inventory.actualHashes, deps.knownRevisions);
  const localEditsDetected = !matchesPin && !known;
  const updateEligible = Boolean(known && !matchesPin);

  return {
    status: "installed",
    pin: pin(),
    targetPath,
    matchesPin,
    matchedKnownRevision: known?.id ?? null,
    updateEligible,
    files,
    localEditsDetected,
    message: matchesPin
      ? `Installed and matches pinned PSS ${PSS_RELEASE} (${PSS_COMMIT.slice(0, 12)}). Global Update syncs to this pin, not latest upstream. Static checksum verify only — not runtime provider verification.`
      : known
        ? `Installed content matches known revision ${known.label} (${known.commit.slice(0, 12)}). Eligible to sync to pinned ${PSS_RELEASE}.`
        : `Installed content does not match any known PSS Global revision. Treated as local/custom modification; Update is blocked.`,
  };
}

async function snapshotTarget(deps: GlobalDeps, targetDir: string): Promise<string> {
  await mkdir(deps.layout.backupRoot, { recursive: true });
  const backupPath = await mkdtemp(join(deps.layout.backupRoot, `backup-${deps.now()}-`));
  await cp(targetDir, join(backupPath, PSS_SKILL_ID), { recursive: true });
  await writeFile(
    join(backupPath, "manifest.json"),
    JSON.stringify({ createdAt: new Date(deps.now()).toISOString(), pin: pin(), source: targetDir }, null, 2),
  );
  return backupPath;
}

async function installStaged(deps: GlobalDeps, staged: string): Promise<void> {
  await mkdir(deps.layout.agentsSkillsDir, { recursive: true });
  const kind = await pathKind(deps.layout.targetDir);
  if (kind !== "missing") {
    throw new Error("Refusing to overwrite an existing Global Management Skill target.");
  }
  await rename(staged, deps.layout.targetDir);
}

async function restoreFromRetired(
  targetDir: string,
  retired: string,
  failedNew: string,
): Promise<{ restored: boolean; detail: string }> {
  const targetKind = await pathKind(targetDir);
  if (targetKind !== "missing") {
    await rename(targetDir, failedNew).catch(() => undefined);
  }
  try {
    await rename(retired, targetDir);
    return { restored: true, detail: "Previous installation restored from the pre-replacement copy." };
  } catch (error) {
    return {
      restored: false,
      detail: `Could not restore previous installation: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export async function verifyGlobal(deps: GlobalDeps) {
  return withGlobalMutationLock("verify", async () => {
    const status = await readGlobalStatus(deps);
    if (status.status === "installed" && status.matchesPin) {
      return {
        ok: true as const,
        action: "verify" as const,
        status,
        backupPath: null,
        message: status.message,
      };
    }
    return {
      ok: false as const,
      action: "verify" as const,
      status,
      message: status.message,
    };
  });
}

export async function installGlobal(deps: GlobalDeps, confirmed: true) {
  return withGlobalMutationLock("install", async () => {
    if (confirmed !== true) {
      return { ok: false as const, action: "install" as const, status: null, message: "Confirmation required." };
    }
    const before = await readGlobalStatus(deps);
    if (before.status === "installed" && before.matchesPin) {
      return {
        ok: true as const,
        action: "install" as const,
        status: before,
        backupPath: null,
        message: "Already installed and matches the pinned release. No changes made.",
      };
    }
    if (before.status !== "missing") {
      return {
        ok: false as const,
        action: "install" as const,
        status: before,
        message: "Install refused: target exists or conflicts. Use Update only from a known revision, or resolve the conflict manually.",
      };
    }

    await mkdir(deps.layout.stagingRoot, { recursive: true });
    const workRoot = await mkdtemp(join(deps.layout.stagingRoot, "install-"));
    try {
      const staged = await deps.materializePinnedSkill(workRoot);
      await installStaged(deps, staged);
      const status = await readGlobalStatus(deps);
      if (status.status !== "installed" || !status.matchesPin) {
        return {
          ok: false as const,
          action: "install" as const,
          status,
          message: "Install finished but post-check did not match the pin.",
        };
      }
      return {
        ok: true as const,
        action: "install" as const,
        status,
        backupPath: null,
        message: `Installed Global Management Skill from pinned PSS ${PSS_RELEASE} (${PSS_COMMIT.slice(0, 12)}).`,
      };
    } catch (error) {
      return {
        ok: false as const,
        action: "install" as const,
        status: await readGlobalStatus(deps).catch(() => null),
        message: error instanceof Error ? error.message : String(error),
      };
    } finally {
      await rm(workRoot, { recursive: true, force: true }).catch(() => undefined);
    }
  });
}

export async function updateGlobal(deps: GlobalDeps, confirmed: true) {
  return withGlobalMutationLock("update", async () => {
    if (confirmed !== true) {
      return { ok: false as const, action: "update" as const, status: null, message: "Confirmation required." };
    }
    const before = await readGlobalStatus(deps);
    if (before.status === "missing") {
      return {
        ok: false as const,
        action: "update" as const,
        status: before,
        message: "Nothing to update. Use Install first.",
      };
    }
    if (before.status === "conflict") {
      return {
        ok: false as const,
        action: "update" as const,
        status: before,
        message: "Update refused: resolve filesystem conflicts first. Existing files were not modified.",
      };
    }
    if (before.status === "installed" && before.matchesPin) {
      return {
        ok: true as const,
        action: "update" as const,
        status: before,
        backupPath: null,
        message: `Already at pinned PSS ${PSS_RELEASE}. Global Update does not follow latest upstream automatically.`,
      };
    }
    if (before.status === "installed" && before.localEditsDetected) {
      return {
        ok: false as const,
        action: "update" as const,
        status: before,
        message: "Update refused: installed content is not a known PSS Global revision (local/custom modification). Existing files were not modified.",
      };
    }
    if (before.status === "installed" && !before.updateEligible) {
      return {
        ok: false as const,
        action: "update" as const,
        status: before,
        message: "Update refused: installed content is not eligible to sync to the pinned release.",
      };
    }

    await mkdir(deps.layout.stagingRoot, { recursive: true });
    const workRoot = await mkdtemp(join(deps.layout.stagingRoot, "update-"));
    let backupPath: string | null = null;
    const retired = join(workRoot, "retired");
    const failedNew = join(workRoot, "failed-new");
    try {
      backupPath = await snapshotTarget(deps, deps.layout.targetDir);
      const staged = await deps.materializePinnedSkill(workRoot);

      // Revalidate after staging (may include network) and immediately before replacement.
      // An external edit during staging must not be overwritten.
      const fresh = await readGlobalStatus(deps);
      if (fresh.status === "installed" && fresh.matchesPin) {
        return {
          ok: true as const,
          action: "update" as const,
          status: fresh,
          backupPath,
          message: `Already at pinned PSS ${PSS_RELEASE} (revalidated after staging). Global Update does not follow latest upstream automatically. Backup preserved at ${backupPath}.`,
        };
      }
      if (fresh.status === "conflict") {
        return {
          ok: false as const,
          action: "update" as const,
          status: fresh,
          backupPath,
          restored: false,
          message: `Update refused after revalidation: filesystem conflict appeared during staging. Existing files were not modified. Backup preserved at ${backupPath}.`,
        };
      }
      if (fresh.status !== "installed" || fresh.localEditsDetected || !fresh.updateEligible) {
        return {
          ok: false as const,
          action: "update" as const,
          status: fresh,
          backupPath,
          restored: false,
          message: `Update refused after revalidation: target changed during staging and is no longer a known eligible revision. Existing files were not modified. Backup preserved at ${backupPath}.`,
        };
      }
      if (
        before.status === "installed" &&
        fresh.matchedKnownRevision &&
        before.matchedKnownRevision &&
        fresh.matchedKnownRevision !== before.matchedKnownRevision
      ) {
        return {
          ok: false as const,
          action: "update" as const,
          status: fresh,
          backupPath,
          restored: false,
          message: `Update refused after revalidation: installed known revision changed during staging (${before.matchedKnownRevision} → ${fresh.matchedKnownRevision}). Existing files were not modified. Backup preserved at ${backupPath}.`,
        };
      }

      const replacement = join(workRoot, "replacement");
      await rename(staged, replacement);
      await rename(deps.layout.targetDir, retired);
      try {
        await rename(replacement, deps.layout.targetDir);
      } catch (error) {
        const recovery = await restoreFromRetired(deps.layout.targetDir, retired, failedNew);
        return {
          ok: false as const,
          action: "update" as const,
          status: await readGlobalStatus(deps).catch(() => null),
          backupPath,
          restored: recovery.restored,
          message: `Replacement failed: ${error instanceof Error ? error.message : String(error)}. ${recovery.detail} Backup preserved at ${backupPath}.`,
        };
      }

      const status = await readGlobalStatus(deps);
      if (status.status !== "installed" || !status.matchesPin) {
        const recovery = await restoreFromRetired(deps.layout.targetDir, retired, failedNew);
        return {
          ok: false as const,
          action: "update" as const,
          status: await readGlobalStatus(deps).catch(() => status),
          backupPath,
          restored: recovery.restored,
          message: `Update post-check failed. ${recovery.detail} Backup preserved at ${backupPath}.`,
        };
      }

      await rm(retired, { recursive: true, force: true });
      return {
        ok: true as const,
        action: "update" as const,
        status,
        backupPath,
        message: `Synced Global Management Skill to pinned PSS ${PSS_RELEASE} (not latest upstream). Backup: ${backupPath}.`,
      };
    } catch (error) {
      let restored = false;
      if ((await pathKind(retired)) === "dir") {
        const recovery = await restoreFromRetired(deps.layout.targetDir, retired, failedNew);
        restored = recovery.restored;
      }
      return {
        ok: false as const,
        action: "update" as const,
        status: await readGlobalStatus(deps).catch(() => null),
        backupPath,
        restored,
        message: `${error instanceof Error ? error.message : String(error)}${backupPath ? ` Backup preserved at ${backupPath}.` : ""}`,
      };
    } finally {
      // Never delete a retired tree that is still the recoverable previous install.
      // Backup under backupRoot is always preserved separately.
      if ((await pathKind(retired)) !== "dir") {
        await rm(workRoot, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  });
}
