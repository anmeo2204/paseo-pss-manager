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
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import {
  PSS_COMMIT,
  PSS_GLOBAL_FILES,
  PSS_RELEASE,
  PSS_REPO_URL,
  PSS_SKILL_ID,
} from "../shared/pss-pin";
import type { GlobalStatus } from "../shared/rpc";
import { sha256File } from "./hash";
import { defaultGlobalLayout, type GlobalLayout } from "./paths";

const execFileAsync = promisify(execFile);

export type ExecResult = { stdout: string; stderr: string };

export type PinFile = { relativePath: string; sha256: string };

export type GlobalDeps = {
  layout: GlobalLayout;
  execCommand: (command: string, args: string[], options?: { cwd?: string; timeout?: number }) => Promise<ExecResult>;
  now: () => number;
  pinFiles: readonly PinFile[];
  /** Returns a staged skill directory containing exactly pinFiles. */
  materializePinnedSkill: (workRoot: string) => Promise<string>;
};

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

  const inventory = await listRelativeFiles(staged);
  const expected = deps.pinFiles.map((file) => file.relativePath);
  if (inventory.join("\n") !== expected.join("\n")) {
    throw new Error(`Staged inventory mismatch: ${inventory.join(", ")}`);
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

async function listRelativeFiles(root: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(root, entry.name);
    if (entry.isDirectory()) out.push(...(await listRelativeFiles(full, relative)));
    else if (entry.isFile()) out.push(relative);
  }
  return out.sort();
}

async function fileChecks(targetDir: string, pinFiles: readonly PinFile[]) {
  const files = [];
  for (const expected of pinFiles) {
    const full = join(targetDir, expected.relativePath);
    try {
      const actualSha256 = await sha256File(full);
      files.push({
        relativePath: expected.relativePath,
        expectedSha256: expected.sha256,
        actualSha256,
        matches: actualSha256 === expected.sha256,
      });
    } catch {
      files.push({
        relativePath: expected.relativePath,
        expectedSha256: expected.sha256,
        actualSha256: null,
        matches: false,
      });
    }
  }
  return files;
}

export async function readGlobalStatus(deps: GlobalDeps): Promise<GlobalStatus> {
  const targetPath = deps.layout.targetDir;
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

  const present = await listRelativeFiles(targetPath);
  const expected = deps.pinFiles.map((file) => file.relativePath);
  const unexpected = present.filter((path) => !expected.includes(path));
  const missing = expected.filter((path) => !present.includes(path));
  const files = await fileChecks(targetPath, deps.pinFiles);
  const matchesPin = files.every((file) => file.matches) && unexpected.length === 0 && missing.length === 0;
  const localEditsDetected = files.some((file) => file.actualSha256 && !file.matches);

  if (unexpected.length > 0 || missing.length > 0) {
    return {
      status: "conflict",
      pin: pin(),
      targetPath,
      message: "Installed tree inventory does not match the pinned Global Management Skill files.",
      details: [
        ...missing.map((path) => `missing:${path}`),
        ...unexpected.map((path) => `unexpected:${path}`),
      ],
    };
  }

  return {
    status: "installed",
    pin: pin(),
    targetPath,
    matchesPin,
    files,
    localEditsDetected,
    message: matchesPin
      ? `Installed and matches PSS ${PSS_RELEASE} (${PSS_COMMIT.slice(0, 12)}). Static checksum verify only — not runtime provider verification.`
      : `Installed at target, but content differs from PSS ${PSS_RELEASE} pin. Local edits or wrong revision detected.`,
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
  // Same-filesystem rename into place after staging outside discovery.
  await rename(staged, deps.layout.targetDir);
}

export async function verifyGlobal(deps: GlobalDeps) {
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
  if (status.status === "missing") {
    return {
      ok: false as const,
      action: "verify" as const,
      status,
      message: status.message,
    };
  }
  return {
    ok: false as const,
    action: "verify" as const,
    status,
    message: status.status === "installed" ? status.message : status.message,
  };
}

export async function installGlobal(deps: GlobalDeps, confirmed: true) {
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
      message: "Install refused: target exists or conflicts. Use Update after review, or resolve the conflict manually.",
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
      message: `Installed Global Management Skill from PSS ${PSS_RELEASE} (${PSS_COMMIT.slice(0, 12)}).`,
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
}

export async function updateGlobal(deps: GlobalDeps, confirmed: true) {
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
      message: "Update refused: resolve inventory/symlink conflicts first.",
    };
  }
  if (before.status === "installed" && before.matchesPin) {
    return {
      ok: true as const,
      action: "update" as const,
      status: before,
      backupPath: null,
      message: "Already at the pinned release. No changes made.",
    };
  }
  // Hash mismatch may mean an older revision or local edits. Confirmation already happened;
  // snapshot the whole tree outside discovery before replacing.

  await mkdir(deps.layout.stagingRoot, { recursive: true });
  const workRoot = await mkdtemp(join(deps.layout.stagingRoot, "update-"));
  let backupPath: string | null = null;
  try {
    backupPath = await snapshotTarget(deps, deps.layout.targetDir);
    const staged = await deps.materializePinnedSkill(workRoot);
    const replacement = join(workRoot, "replacement");
    await rename(staged, replacement);
    // Replace whole directory: move old aside, move new in, remove old.
    const retired = join(workRoot, "retired");
    await rename(deps.layout.targetDir, retired);
    try {
      await rename(replacement, deps.layout.targetDir);
    } catch (error) {
      await rename(retired, deps.layout.targetDir).catch(() => undefined);
      throw error;
    }
    await rm(retired, { recursive: true, force: true });

    const status = await readGlobalStatus(deps);
    if (status.status !== "installed" || !status.matchesPin) {
      return {
        ok: false as const,
        action: "update" as const,
        status,
        message: `Update post-check failed. Backup kept at ${backupPath}.`,
      };
    }
    return {
      ok: true as const,
      action: "update" as const,
      status,
      backupPath,
      message: `Updated Global Management Skill to PSS ${PSS_RELEASE}. Backup: ${backupPath}.`,
    };
  } catch (error) {
    return {
      ok: false as const,
      action: "update" as const,
      status: await readGlobalStatus(deps).catch(() => null),
      message: `${error instanceof Error ? error.message : String(error)}${backupPath ? ` Backup: ${backupPath}` : ""}`,
    };
  } finally {
    await rm(workRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Used by tests to assert parent dir creation without installing. */
export async function ensureAgentsSkillsDir(deps: GlobalDeps): Promise<void> {
  await mkdir(deps.layout.agentsSkillsDir, { recursive: true });
  await stat(deps.layout.agentsSkillsDir);
}
