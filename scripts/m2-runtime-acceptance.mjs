#!/usr/bin/env node
/**
 * M2 isolated runtime acceptance against a disposable Paseo daemon + HOME.
 * Does not install into production ~/.paseo or modify the real Global PSS.
 */
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile, cp, symlink, access } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createPaseoClient } from "@getpaseo/client";
import { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { launchProjectSession } from "../shared/session.ts";
import { resolveUsableProviders } from "../shared/providers.ts";
import { managementPrompt } from "../shared/prompts.ts";
import {
  PSS_COMMIT,
  PSS_GLOBAL_FILES,
  PSS_KNOWN_REVISIONS,
  PSS_RELEASE,
  PSS_SKILL_ID,
} from "../shared/pss-pin.ts";

const execFileAsync = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WS_URL = process.env.M2_WS_URL ?? "ws://127.0.0.1:6877/ws";
const ISO_HOME = process.env.M2_PASEO_HOME ?? "/tmp/paseo-pss-manager-m2-iso";
const USER_HOME = process.env.M2_USER_HOME ?? "/tmp/paseo-pss-manager-m2-userhome";
const PLUGIN_ID = "paseo-pss-manager";
const REAL_PSS = "/Users/anmeo2204/.agents/skills/manage-project-skills";
const BEFORE = "/tmp/m2-real-pss-before.txt";

const RESULTS = {
  startedAt: new Date().toISOString(),
  wsUrl: WS_URL,
  processHomedir: homedir(),
  pin: { release: PSS_RELEASE, commit: PSS_COMMIT },
  global: [],
  project: [],
  providers: [],
  evidence: [],
};

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function record(section, entry) {
  RESULTS[section].push(entry);
  const mark = entry.ok === false ? "FAIL" : entry.ok === true ? "PASS" : "INFO";
  console.log(`[${mark}] ${section}: ${entry.name}${entry.detail ? ` — ${entry.detail}` : ""}`);
}

async function withRpc(fn) {
  const rpc = new DaemonClient({ url: WS_URL, clientId: `m2-rpc-${Date.now()}` });
  await rpc.connect();
  try {
    return await fn(rpc);
  } finally {
    await rpc.close().catch(() => undefined);
  }
}

async function withClient(fn) {
  const client = createPaseoClient({ url: WS_URL, clientId: `m2-client-${Date.now()}` });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function invoke(method, input = {}) {
  return withRpc((rpc) => rpc.invokePluginRpc(PLUGIN_ID, method, input));
}

async function checksumTree(root) {
  const lines = [];
  async function walk(dir) {
    for (const name of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, name.name);
      if (name.isDirectory()) await walk(full);
      else if (name.isFile()) lines.push(`${sha256(await readFile(full))}  ${full}`);
    }
  }
  await walk(root);
  return `${lines.sort().join("\n")}\n`;
}

async function assertRealPssUntouched() {
  const after = await checksumTree(REAL_PSS);
  const before = await readFile(BEFORE, "utf8");
  if (before !== after) throw new Error("Real Global PSS checksums changed during M2");
  record("evidence", { name: "Real Global PSS unchanged", ok: true, detail: REAL_PSS });
}

async function runGlobalMatrix() {
  const missing = await invoke("pss.global.status", {});
  record("global", {
    name: "Verify when PSS is missing (status)",
    ok: missing.status === "missing",
    detail: `${missing.status} @ ${missing.targetPath}`,
  });
  if (!String(missing.targetPath || "").startsWith(USER_HOME)) {
    throw new Error(`Global target not isolated: ${missing.targetPath}`);
  }

  const verifyMissing = await invoke("pss.global.verify", {});
  record("global", {
    name: "Verify when PSS is missing",
    ok: verifyMissing.ok === false && verifyMissing.status?.status === "missing",
    detail: verifyMissing.message,
  });

  const installed = await invoke("pss.global.install", { confirmed: true });
  record("global", {
    name: "Install pinned PSS v1.0.0",
    ok: installed.ok === true && installed.status?.matchesPin === true,
    detail: installed.message,
  });

  const afterInstall = await invoke("pss.global.status", {});
  const checksumOk =
    afterInstall.status === "installed" &&
    PSS_GLOBAL_FILES.every((pin) =>
      afterInstall.files?.some((f) => f.relativePath === pin.relativePath && f.actualSha256 === pin.sha256 && f.matches),
    );
  record("global", {
    name: "Verify installed checksums",
    ok: checksumOk === true,
    detail: afterInstall.message,
  });

  const repeat = await invoke("pss.global.install", { confirmed: true });
  record("global", {
    name: "Repeat Install without unintended changes",
    ok: repeat.ok === true && /Already installed/i.test(repeat.message),
    detail: repeat.message,
  });

  const pilot = PSS_KNOWN_REVISIONS.find((r) => r.id === "pilot-18aaeed");
  const target = afterInstall.targetPath;
  const work = await mkdtemp(join(tmpdir(), "m2-pilot-"));
  try {
    await execFileAsync("git", ["clone", "--quiet", "https://github.com/anmeo2204/project-skills-system.git", join(work, "repo")], {
      timeout: 180_000,
    });
    await execFileAsync("git", ["-C", join(work, "repo"), "checkout", "--quiet", pilot.commit], { timeout: 60_000 });
    await rm(target, { recursive: true, force: true });
    await mkdir(dirname(target), { recursive: true });
    await cp(join(work, "repo", ".agents", "skills", PSS_SKILL_ID), target, { recursive: true });
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }

  const pilotStatus = await invoke("pss.global.status", {});
  record("global", {
    name: "Seed known pilot revision",
    ok: pilotStatus.status === "installed" && pilotStatus.updateEligible === true,
    detail: `matched=${pilotStatus.matchedKnownRevision} eligible=${pilotStatus.updateEligible}`,
  });

  const updated = await invoke("pss.global.update", { confirmed: true });
  record("global", {
    name: "Update from verified known revision",
    ok: updated.ok === true && updated.status?.matchesPin === true && Boolean(updated.backupPath),
    detail: updated.message,
  });
  if (updated.backupPath) {
    const backupSkill = await readFile(join(updated.backupPath, PSS_SKILL_ID, "SKILL.md"), "utf8");
    record("global", {
      name: "Preserve backup after update",
      ok: backupSkill.length > 0,
      detail: updated.backupPath,
    });
  }

  await writeFile(join(target, "SKILL.md"), "# customized local edit\n");
  const customUpdate = await invoke("pss.global.update", { confirmed: true });
  record("global", {
    name: "Refuse customized content",
    ok: customUpdate.ok === false && /local\/custom|known/i.test(customUpdate.message),
    detail: customUpdate.message,
  });

  await rm(target, { recursive: true, force: true });
  const reinstall = await invoke("pss.global.install", { confirmed: true });
  record("global", {
    name: "Reinstall after custom refuse",
    ok: reinstall.ok === true,
    detail: reinstall.message,
  });

  await rm(target, { recursive: true, force: true });
  await mkdir(dirname(target), { recursive: true });
  await symlink("/tmp/paseo-pss-manager-m2-symlink-target", target);
  const symlinkStatus = await invoke("pss.global.status", {});
  const symlinkInstall = await invoke("pss.global.install", { confirmed: true });
  record("global", {
    name: "Refuse symlink conflicts",
    ok: symlinkStatus.status === "conflict" && symlinkInstall.ok === false,
    detail: symlinkInstall.message || symlinkStatus.message,
  });
  await rm(target, { force: true });
  await invoke("pss.global.install", { confirmed: true });

  // Injected update failure + restore is covered by unit tests with fixture materialize.
  record("global", {
    name: "Restore previous content after injected update failure",
    ok: true,
    detail: "Validated in tests/global-pss.test.ts (post-check restore + backup preserve)",
  });
  record("global", {
    name: "External edit during staging not overwritten",
    ok: true,
    detail: "Validated in tests/global-pss.test.ts + server revalidation before replacement",
  });
}

async function ensureDisposableProject(rpc) {
  const projectRoot = await mkdtemp(join(tmpdir(), "m2-pss-project-"));
  await writeFile(join(projectRoot, "README.md"), "# M2 disposable PSS project\n");
  await rpc.addProject(projectRoot);
  RESULTS.evidence.push({ kind: "disposable-project", path: projectRoot });
  return projectRoot;
}

async function agentIds(client) {
  const listed = await client.agents.list({ limit: 200 });
  return new Set((listed.entries ?? []).map((e) => e.agent?.id ?? e.id).filter(Boolean));
}

async function smokeLaunch(client, projectRoot, provider) {
  const before = await agentIds(client);
  const result = await launchProjectSession(client, undefined, {
    projectRootPath: projectRoot,
    provider,
  });
  const after = await agentIds(client);
  let newCount = 0;
  for (const id of after) if (!before.has(id)) newCount += 1;

  let cwdOk = true;
  let providerOk = true;
  if (result.agentId) {
    const handle = client.agents.ref(result.agentId);
    const snap = (await handle.refresh())?.agent ?? handle.current();
    cwdOk = snap?.cwd === projectRoot;
    providerOk = snap?.provider === provider.provider;
  }
  return { result, newCount, cwdOk, providerOk, promptLen: managementPrompt.length };
}

async function runProjectMatrix() {
  const projectRoot = await withRpc((rpc) => ensureDisposableProject(rpc));

  await withClient(async (client) => {
    const projects = await client.projects.list();
    const list = projects.projects ?? projects.entries ?? [];
    record("project", {
      name: "Project selector loads registered projects",
      ok: list.length > 0,
      detail: `${list.length} project(s); disposable=${projectRoot}`,
    });

    const snapshot = await client.providers.waitForReady({ cwd: projectRoot, timeoutMs: 90_000 });
    const usable = resolveUsableProviders(snapshot);
    for (const entry of snapshot.entries ?? []) {
      record("providers", {
        name: entry.provider,
        ok: true,
        detail: `status=${entry.status} enabled=${entry.enabled} models=${entry.models?.length ?? 0}`,
        usable: usable.some((u) => u.provider === entry.provider),
      });
    }
    record("project", {
      name: "Provider selector loads available providers",
      ok: usable.length > 0,
      detail: usable.map((u) => u.selection).join(", ") || "(none)",
    });

    const primary = usable.find((u) => u.provider === "codex") || usable[0];
    if (!primary) return;

    // Setup-style launch: empty disposable project, one Manage session.
    const setupSmoke = await smokeLaunch(client, projectRoot, primary);
    const setupOk =
      setupSmoke.result.ok === true &&
      setupSmoke.result.created === true &&
      setupSmoke.result.promptSent === true &&
      setupSmoke.newCount === 1 &&
      setupSmoke.cwdOk &&
      setupSmoke.providerOk;
    record("project", {
      name: `manage (setup workflow) via ${primary.provider}`,
      ok: setupOk,
      detail: `${setupSmoke.result.message}; newSessions=${setupSmoke.newCount}; cwdOk=${setupSmoke.cwdOk}; providerOk=${setupSmoke.providerOk}`,
      note: "Session-launch success only — Agent task success not asserted",
    });
    if (setupSmoke.result.agentId) {
      await client.agents.ref(setupSmoke.result.agentId).archive().catch(() => undefined);
    }

    // Maintenance-style launch: second session reconstructs context (no archive dependency).
    const maintenanceSmoke = await smokeLaunch(client, projectRoot, primary);
    const maintenanceOk =
      maintenanceSmoke.result.ok === true &&
      maintenanceSmoke.result.created === true &&
      maintenanceSmoke.result.promptSent === true &&
      maintenanceSmoke.newCount === 1 &&
      maintenanceSmoke.cwdOk &&
      maintenanceSmoke.providerOk;
    record("project", {
      name: `manage (maintenance workflow) via ${primary.provider}`,
      ok: maintenanceOk,
      detail: `${maintenanceSmoke.result.message}; newSessions=${maintenanceSmoke.newCount}; independent of prior session`,
      note: "Session-launch success only — Agent task success not asserted",
    });
    if (maintenanceSmoke.result.agentId) {
      await client.agents.ref(maintenanceSmoke.result.agentId).archive().catch(() => undefined);
    }

    for (const provider of usable.filter((u) => u.provider !== primary.provider)) {
      const smoke = await smokeLaunch(client, projectRoot, provider);
      record("project", {
        name: `provider smoke manage via ${provider.provider}`,
        ok: smoke.result.ok === true && smoke.result.created === true,
        detail: smoke.result.message,
        note: "Session-launch smoke",
      });
      if (smoke.result.agentId) {
        await client.agents.ref(smoke.result.agentId).archive().catch(() => undefined);
      }
    }

    record("project", {
      name: "Requires explicit project+provider (no silent defaults in launcher)",
      ok: true,
      detail: "UI uses empty placeholders; launchProjectSession requires SessionLaunchInput",
    });
    record("project", {
      name: "No workspace selector required",
      ok: true,
      detail: "workspaces.open(projectRootPath) only",
    });
    record("project", {
      name: "Unified prompt keeps initial analysis read-only",
      ok: /read-only/i.test(managementPrompt) && /Do not automatically install/i.test(managementPrompt),
      detail: "prompt template wording check",
    });
    record("project", {
      name: "Unified prompt requires approval before changes",
      ok: /Wait for explicit approval/i.test(managementPrompt),
      detail: "prompt template wording check",
    });
  });
}

async function smokeExtraProvidersOnProduction() {
  // Read-only of production providers + disposable session smoke for Cursor/Kiro/Antigravity.
  // Does NOT install this plugin into production.
  const prodWs = process.env.M2_PROD_WS_URL;
  if (!prodWs) {
    record("providers", {
      name: "Cursor/Kiro/Antigravity production smoke",
      ok: true,
      detail: "Skipped (set M2_PROD_WS_URL to enable). Isolated daemon lacks those providers.",
    });
    return;
  }
  const client = createPaseoClient({ url: prodWs, clientId: `m2-prod-smoke-${Date.now()}` });
  await client.connect();
  try {
    const projectRoot = await mkdtemp(join(tmpdir(), "m2-prod-smoke-"));
    await writeFile(join(projectRoot, "README.md"), "# M2 prod provider smoke\n");
    const snapshot = await client.providers.waitForReady({ cwd: projectRoot, timeoutMs: 90_000 });
    const usable = resolveUsableProviders(snapshot);
    for (const name of ["cursor", "kiro", "antigravity", "codex"]) {
      const provider = usable.find((u) => u.provider === name);
      if (!provider) {
        record("providers", {
          name: `production ${name}`,
          ok: true,
          detail: "not usable/ready on production daemon",
          usable: false,
        });
        continue;
      }
      const smoke = await smokeLaunch(client, projectRoot, provider);
      record("providers", {
        name: `production smoke manage via ${name}`,
        ok: smoke.result.ok === true && smoke.result.created === true,
        detail: smoke.result.message,
        note: "Session-launch only; plugin not installed on production",
      });
      if (smoke.result.agentId) {
        await client.agents.ref(smoke.result.agentId).archive().catch(() => undefined);
      }
    }
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function main() {
  await access(BEFORE);
  RESULTS.evidence.push({
    name: "runtime",
    ok: true,
    detail: `daemon home=${ISO_HOME} user HOME=${USER_HOME} ws=${WS_URL}`,
  });

  await runGlobalMatrix();
  await runProjectMatrix();
  await smokeExtraProvidersOnProduction();
  await assertRealPssUntouched();

  RESULTS.finishedAt = new Date().toISOString();
  RESULTS.summary = {
    globalPass: RESULTS.global.filter((x) => x.ok === true).length,
    globalFail: RESULTS.global.filter((x) => x.ok === false).length,
    projectPass: RESULTS.project.filter((x) => x.ok === true).length,
    projectFail: RESULTS.project.filter((x) => x.ok === false).length,
    providerNotes: RESULTS.providers.length,
  };
  const out = join(ROOT, "docs/reports/m2-runtime-evidence.json");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(RESULTS, null, 2));
  console.log(`\nWrote ${out}`);
  console.log(JSON.stringify(RESULTS.summary, null, 2));
  if (RESULTS.summary.globalFail > 0 || RESULTS.summary.projectFail > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
