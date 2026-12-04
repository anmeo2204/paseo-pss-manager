#!/usr/bin/env node
/**
 * M3 UX acceptance: Global status RPC + disposable setup/maintenance Manage sessions.
 * Does not mutate real Global PSS. Session-launch success ≠ Agent task completion.
 */
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile, cp } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPaseoClient } from "@getpaseo/client";
import { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { launchProjectSession } from "../shared/session.ts";
import { resolveUsableProviders } from "../shared/providers.ts";
import { MANAGEMENT_ACTION, MANAGEMENT_SESSION_TITLE, managementPrompt } from "../shared/prompts.ts";
import { PSS_COMMIT, PSS_RELEASE } from "../shared/pss-pin.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WS_URL = process.env.M3_WS_URL ?? "ws://127.0.0.1:6767/ws";
const PLUGIN_ID = "paseo-pss-manager";
const REAL_PSS = join(homedir(), ".agents/skills/manage-project-skills");
const BEFORE = process.env.M3_REAL_PSS_BEFORE ?? "/tmp/m3-real-pss-before.txt";

const RESULTS = {
  startedAt: new Date().toISOString(),
  wsUrl: WS_URL,
  pin: { release: PSS_RELEASE, commit: PSS_COMMIT },
  checks: [],
};

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function record(name, ok, detail, extra = {}) {
  RESULTS.checks.push({ name, ok, detail, ...extra });
  console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`);
}

async function withRpc(fn) {
  const rpc = new DaemonClient({ url: WS_URL, clientId: `m3-rpc-${Date.now()}` });
  await rpc.connect();
  try {
    return await fn(rpc);
  } finally {
    await rpc.close().catch(() => undefined);
  }
}

async function withClient(fn) {
  const client = createPaseoClient({ url: WS_URL, clientId: `m3-client-${Date.now()}` });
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

async function agentIds(client) {
  const listed = await client.agents.list({ limit: 200 });
  return new Set((listed.entries ?? []).map((e) => e.agent?.id ?? e.id).filter(Boolean));
}

async function smokeManage(client, projectRoot, provider) {
  const before = await agentIds(client);
  const result = await launchProjectSession(client, undefined, {
    projectRootPath: projectRoot,
    provider,
  });
  const after = await agentIds(client);
  let newCount = 0;
  for (const id of after) if (!before.has(id)) newCount += 1;

  let cwdOk = false;
  let providerOk = false;
  if (result.agentId) {
    const handle = client.agents.ref(result.agentId);
    const snap = (await handle.refresh())?.agent ?? handle.current();
    cwdOk = snap?.cwd === projectRoot;
    providerOk = snap?.provider === provider.provider;
  }
  return { result, newCount, cwdOk, providerOk };
}

async function main() {
  const status = await invoke("pss.global.status", {});
  record(
    "Global status auto-inspect RPC",
    status?.status === "installed" || status?.status === "missing" || status?.status === "conflict",
    `${status?.status}; matchesPin=${status?.matchesPin ?? "n/a"}; updateEligible=${status?.updateEligible ?? "n/a"}`,
  );

  if (status?.status === "installed" && status.matchesPin) {
    const verify = await invoke("pss.global.verify", {});
    record("Global Verify (matching pin)", verify.ok === true, verify.message);
  }

  const beforeHashes = await readFile(BEFORE, "utf8");

  await withClient(async (client) => {
    const setupRoot = await mkdtemp(join(tmpdir(), "m3-pss-setup-"));
    await writeFile(join(setupRoot, "README.md"), "# M3 disposable setup fixture\n");

    const maintenanceRoot = await mkdtemp(join(tmpdir(), "m3-pss-maint-"));
    await writeFile(join(maintenanceRoot, "README.md"), "# M3 disposable maintenance fixture\n");
    await mkdir(join(maintenanceRoot, ".agents", "skills"), { recursive: true });
    await writeFile(
      join(maintenanceRoot, ".agents", "skills", "README.md"),
      "placeholder skill inventory for maintenance workflow\n",
    );
    // Copy a tiny known skill from this plugin's sibling PSS if available for realism.
    const sampleSkill = join(ROOT, "..", "project-skills-system", ".agents", "skills", "manage-project-skills");
    try {
      await cp(sampleSkill, join(maintenanceRoot, ".agents", "skills", "manage-project-skills"), {
        recursive: true,
      });
    } catch {
      // optional
    }

    const snapshot = await client.providers.waitForReady({ cwd: setupRoot, timeoutMs: 90_000 });
    const usable = resolveUsableProviders(snapshot);
    const primary = usable.find((u) => u.provider === "codex") || usable[0];
    record(
      "Provider discovery for disposable project",
      Boolean(primary),
      primary ? primary.selection : "none ready",
    );
    if (!primary) return;

    const setup = await smokeManage(client, setupRoot, primary);
    record(
      "Setup workflow: one Manage session",
      setup.result.ok === true &&
        setup.result.created === true &&
        setup.result.promptSent === true &&
        setup.newCount === 1 &&
        setup.cwdOk &&
        setup.providerOk,
      `${setup.result.message}; new=${setup.newCount}; cwdOk=${setup.cwdOk}; providerOk=${setup.providerOk}`,
      {
        note: "Session-launch only — Agent task completion not asserted",
        agentId: setup.result.agentId,
        projectRoot: setupRoot,
        promptTitle: MANAGEMENT_SESSION_TITLE,
        action: MANAGEMENT_ACTION,
        promptBytes: managementPrompt.length,
      },
    );
    if (setup.result.agentId) {
      await client.agents.ref(setup.result.agentId).archive().catch(() => undefined);
    }

    const maintenance = await smokeManage(client, maintenanceRoot, primary);
    record(
      "Maintenance workflow: independent new Manage session",
      maintenance.result.ok === true &&
        maintenance.result.created === true &&
        maintenance.result.promptSent === true &&
        maintenance.newCount === 1 &&
        maintenance.cwdOk &&
        maintenance.providerOk,
      `${maintenance.result.message}; new=${maintenance.newCount}; independent of archived setup session`,
      {
        note: "Session-launch only — Agent task completion not asserted",
        agentId: maintenance.result.agentId,
        projectRoot: maintenanceRoot,
      },
    );
    if (maintenance.result.agentId) {
      await client.agents.ref(maintenance.result.agentId).archive().catch(() => undefined);
    }

    record(
      "Unified prompt wording (read-only start + approval)",
      /read-only/i.test(managementPrompt) && /Wait for explicit approval/i.test(managementPrompt),
      "manage.md / shared/prompts.ts",
    );
  });

  const skillAfter = `${sha256(await readFile(join(REAL_PSS, "SKILL.md")))}  ${join(REAL_PSS, "SKILL.md")}\n${sha256(await readFile(join(REAL_PSS, "references/discovery-review.md")))}  ${join(REAL_PSS, "references/discovery-review.md")}\n`;
  const beforeNorm = beforeHashes.endsWith("\n") ? beforeHashes : `${beforeHashes}\n`;
  record("Real Global PSS unchanged", beforeNorm === skillAfter, REAL_PSS);

  RESULTS.finishedAt = new Date().toISOString();
  RESULTS.summary = {
    pass: RESULTS.checks.filter((c) => c.ok).length,
    fail: RESULTS.checks.filter((c) => !c.ok).length,
  };
  const out = join(ROOT, "docs/reports/m3-ux-evidence.json");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(RESULTS, null, 2));
  console.log(`\nWrote ${out}`);
  console.log(JSON.stringify(RESULTS.summary, null, 2));
  if (RESULTS.summary.fail > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
