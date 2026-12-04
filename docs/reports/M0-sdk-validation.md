# M0 SDK Validation — Paseo PSS Manager

**Date:** 2026-12-04  
**Baseline:** PSS Core v1.0.0 (`https://github.com/anmeo2204/project-skills-system`)  
**Verdict:** **CONDITIONAL GO** for M1

All 7 required capabilities exist in native Paseo Plugin/SDK APIs. No Provider Adapter, Workspace Engine, database, orchestration service, or PSS Core changes are required.

Evidence classes:

- **S** — verified from official docs, type definitions, and existing plugins
- **R** — observed on this host at validation time

No plugin was implemented and no system-mutating runtime experiment was run (M0 constraints).

---

## 1. Versions

| Component | Version | Evidence |
|---|---|---|
| Paseo Desktop | **0.18.1** | `Info.plist`; UA `Paseo/0.18.1` in daemon log (**R**) |
| Daemon | **0.18.1** | `daemonVersion` in `~/.paseo/daemon.log` (**R**) |
| Builtin plugins package | **0.18.1** | `/Applications/Paseo.app/.../builtin-plugins/package.json` (**R**) |
| Matching Plugin SDK | **`@getpaseo/plugin` / `client` / `protocol` `0.18.1`** | npm peer set for that release; matches runtime (**S**) |
| Global CLI (`paseo`) | **0.12.0** | `npm -g @getpaseo/cli` — outdated; rejects current `config.json` (`daemon.usage`) (**R**) |
| npm latest `@getpaseo/plugin` | 0.19.1 | Newer than this host; do **not** target for M1 on 0.18.1 (**S**) |

Reference plugins on disk (compile targets, not this host’s bundled runtime SDK):

- Project Skills: `@getpaseo/*` `0.17.4`
- Worklane: `@getpaseo/*` `0.16.0`

---

## 2. Capability matrix

| # | Capability | Result | Verified how |
|---|---|---|---|
| 1 | Register one plugin screen | **OK** | **S** docs + types + Project Skills / Worklane |
| 2 | List projects + directory | **OK** | **S** SDK + Project Skills `target-picker` |
| 3 | List available providers | **OK** | **S** SDK + Project Skills; daemon serves `get_providers_snapshot` (**R** metrics) |
| 4 | Create Agent Session at project dir + provider | **OK** | **S** official SDK; daemon creates agents with `cwd` (**R** logs) |
| 5 | Send initial prompt | **OK** | **S** `prompt` on create and/or `handle.send()` |
| 6 | Navigate to created session | **OK** | **S** `navigation.openAgent`; Worklane production pattern |
| 7 | Run local commands from plugin server | **OK** | **S** `execCommand` / `spawnProcess` |

---

## 3. APIs (name, signature, source)

### 1) Register screen

```ts
client.addScreen({
  id: string;
  title: PluginScreenTitle;
  Component: ComponentType<PluginScreenProps>;
}): PluginCleanup

client.addSidebarHeaderItem({ id; title; Component }): PluginCleanup
```

Sources:

- [Plugin quickstart](https://paseo.sh/docs/plugins)
- `@getpaseo/plugin` `PluginClientContext`
- Project Skills `index.client.tsx`

### 2) Projects + directory

```ts
const { projects } = await usePaseo().projects.list();
// project.projectId
// project.projectRootPath
// project.projectDisplayName
// project.projectCustomName?
// project.projectKind
```

Sources:

- [SDK reference](https://paseo.sh/docs/sdk/reference)
- `PaseoProjectActions.list`
- `WorkspaceProjectDescriptorPayloadSchema`
- Project Skills `client/target-picker.tsx`

### 3) Providers

```ts
const snapshot = await paseo.providers.snapshot({ cwd?: string });
// snapshot.entries[]:
//   provider, status, enabled, models?, modes?, label?, defaultModeId?

// Prefer when discovery may still be loading:
await paseo.providers.waitForReady({ cwd, timeoutMs })
```

Sources:

- [Providers SDK](https://paseo.sh/docs/sdk/providers)
- `ProviderSnapshotEntry`
- Project Skills `conflict-resolution.tsx`

### 4) Create session (project dir + provider) — no workspace picker

Preferred (reuse active workspace for directory):

```ts
const workspace = await paseo.workspaces.open(projectRootPath); // string | { cwd }
const agent = await workspace.agents.create({
  config: { provider: `${providerId}/${modelId}`, modeId? },
  title?,
  labels?,
  prompt?,
});
```

Also valid (always creates a fresh workspace):

```ts
await paseo.agents.create({
  cwd: projectRootPath,
  config: { provider: "provider/model", modeId? },
  title?,
  labels?,
  prompt?,
});
```

Sources:

- [Workspaces SDK](https://paseo.sh/docs/sdk/workspaces)
- `PaseoAgentCreateOptions`
- Project Skills create-with-`cwd`
- Worklane `workspaces.ref(...).agents.create`

Notes:

- Wire `workspaceId` is optional.
- Daemon resolves/creates project + workspace from `cwd`.
- UI workspace selection is **not** required.

### 5) Initial prompt

```ts
// A) at create
workspace.agents.create({ config, prompt: templateText })

// B) after placement check (Project Skills pattern)
const handle = await workspace.agents.create({ config /* no prompt */ });
await handle.send(templateText);
```

Sources:

- SDK docs
- `PaseoAgentHandle.send`
- Project Skills `conflict-resolution.tsx` / `agent-analysis.tsx`

### 6) Open session UI

```ts
navigation?.openAgent({
  agentId: handle.id,
  serverId?: host.id,
  focusHost?: true,
})
```

Sources:

- Plugin reference / `PluginScreenProps.navigation`
- Worklane `client/session-state.ts` (`openNativeSession`)

Guard: `navigation` / `openAgent` may be absent on older clients — hide or fall back if missing.

### 7) Local commands (Global Actions)

```ts
import { execCommand } from "@getpaseo/plugin/server";

await execCommand(command, args, {
  cwd?,
  env?,
  timeout?,
  signal?,
}); // -> { stdout, stderr }
```

Sources:

- Plugin reference
- `@getpaseo/plugin/server` `process.d.ts`

Pattern: thin `server.handle(rpc, …)` wrapping `execCommand` for Install / Update / Verify PSS. No AI.

---

## 4. Limits / blockers

| Item | Severity | Notes |
|---|---|---|
| Global CLI 0.12.0 vs daemon 0.18.1 | Medium (tooling) | `paseo status` / plugin CLI via global npm fail on current config. Desktop-managed daemon is fine. Upgrade CLI to **0.18.1** before relying on CLI for install/reload, **or** use Settings → Plugins. Needs approval if changing global npm packages. |
| `agents.create({ cwd })` always creates a **fresh** workspace | Medium (UX) | Official behavior. For PSS Manager, use `workspaces.open(cwd)` then `agents.create` to avoid clutter. |
| `navigation.openAgent` optional | Low | Must feature-detect; Worklane already does. |
| No M0 E2E plugin spike | Low | APIs proven by docs/types + existing plugins; this host was not exercised via a PSS Manager build (forbidden in M0). |
| SDK pin | Process | Target **0.18.1**, not 0.19.x, while host is 0.18.1. |
| Global Install/Update/Verify semantics | Product | Mechanism (`execCommand`) verified; exact argv/paths for PSS Core install are product decisions for M1, not SDK gaps. |

**Not blockers:** Provider Adapter, custom Workspace Engine, DB, orchestration service, PSK/SLP/Kanbanly dependency, PSS Core fork.

---

## 5. Simplest M1 shape

1. One plugin: `paseo-plugin.json` with `requirements.paseo: ">=0.18.1"`; pin `@getpaseo/*` **0.18.1**.
2. `index.client.tsx`: one screen + one sidebar header item.
3. Screen: Project selector (`projects.list` → `projectRootPath`) + Provider selector (`providers.snapshot` / `waitForReady`).
4. Project actions: build prompt from local templates → `workspaces.open(path)` → `agents.create({ config: { provider: "id/model" }, prompt })` (or create + `send`) → `navigation.openAgent({ agentId })`.
5. Global actions: server RPCs → `execCommand` only.
6. Agent work stays in PSS Core + `manage-project-skills`; plugin only launches and navigates.

Mirror Project Skills for create/send; mirror Worklane for `openAgent`; prefer `workspaces.open` over raw `agents.create({ cwd })`.

---

## 6. Conclusion

**CONDITIONAL GO for M1.**

Conditions:

1. Develop against Paseo / SDK **0.18.1** (this host).
2. Place sessions via **`workspaces.open(projectRootPath)`** so users never pick a workspace.
3. Guard **`navigation.openAgent`**.
4. Treat global CLI upgrade / any install-path experiment as a separate approved step if needed.

M0 complete. No M1 implementation in this milestone.
