import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { promptTemplates } from "../shared/prompts";
import { launchProjectSession, type SessionLauncherApi } from "../shared/session";

function createApi(options?: {
  cwd?: string;
  provider?: string;
  modeId?: string | null;
  failSend?: boolean;
}): {
  api: SessionLauncherApi;
  opens: string[];
  creates: unknown[];
  sent: string[];
  archived: number;
  openedAgents: string[];
} {
  const opens: string[] = [];
  const creates: unknown[] = [];
  const sent: string[] = [];
  let archived = 0;
  const openedAgents: string[] = [];
  const cwd = options?.cwd ?? "/tmp/project";
  const provider = options?.provider ?? "cursor";
  const modeId = options?.modeId === undefined ? "ask" : options.modeId;

  const api: SessionLauncherApi = {
    workspaces: {
      open: async (path) => {
        opens.push(path);
        return {
          id: "wks_1",
          directory: path,
          agents: {
            create: async (createOptions) => {
              creates.push(createOptions);
              const agent = {
                cwd,
                provider,
                currentModeId: modeId,
              };
              return {
                id: "agent_1",
                workspaceId: "wks_1",
                cwd,
                current: () => agent,
                refresh: async () => ({ agent }),
                send: async (text) => {
                  if (options?.failSend) throw new Error("send failed");
                  sent.push(text);
                },
                archive: async () => {
                  archived += 1;
                },
              };
            },
          },
        };
      },
    },
  };

  return {
    api,
    opens,
    creates,
    sent,
    get archived() {
      return archived;
    },
    openedAgents,
  };
}

describe("launchProjectSession", () => {
  it("opens workspace, creates session, sends prompt, and navigates", async () => {
    const fixture = createApi();
    const openedAgents: string[] = [];
    const result = await launchProjectSession(
      fixture.api,
      { openAgent: ({ agentId }) => openedAgents.push(agentId) },
      {
        action: "scan",
        projectRootPath: "/tmp/project",
        provider: {
          provider: "cursor",
          label: "Cursor",
          model: "composer",
          modeId: "ask",
          selection: "cursor/composer",
        },
      },
    );

    assert.equal(result.ok, true);
    assert.deepEqual(fixture.opens, ["/tmp/project"]);
    assert.equal(fixture.sent[0], promptTemplates.scan);
    assert.deepEqual(openedAgents, ["agent_1"]);
    assert.equal((fixture.creates[0] as { title: string }).title, "PSS — Scan Project");
  });

  it("archives and refuses when placement mismatches", async () => {
    const fixture = createApi({ cwd: "/tmp/other" });
    const result = await launchProjectSession(
      fixture.api,
      { openAgent: () => undefined },
      {
        action: "verify",
        projectRootPath: "/tmp/project",
        provider: {
          provider: "cursor",
          label: "Cursor",
          model: "composer",
          selection: "cursor/composer",
        },
      },
    );

    assert.equal(result.ok, false);
    assert.equal(fixture.archived, 1);
    assert.equal(fixture.sent.length, 0);
  });
});
