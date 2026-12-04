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
} {
  const opens: string[] = [];
  const creates: unknown[] = [];
  const sent: string[] = [];
  let archived = 0;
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
    if (result.ok) {
      assert.equal(result.created, true);
      assert.equal(result.promptSent, true);
      assert.equal(result.opened, true);
      assert.equal(result.agentId, "agent_1");
    }
    assert.deepEqual(fixture.opens, ["/tmp/project"]);
    assert.equal(fixture.sent[0], promptTemplates.scan);
    assert.deepEqual(openedAgents, ["agent_1"]);
  });

  it("archives and refuses when placement mismatches before prompt send", async () => {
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
    assert.equal(result.agentId, "agent_1");
    assert.equal(result.created, true);
    assert.equal(result.promptSent, false);
    assert.equal(fixture.archived, 1);
    assert.equal(fixture.sent.length, 0);
  });

  it("keeps success when prompt was sent but navigation fails", async () => {
    const fixture = createApi();
    const result = await launchProjectSession(
      fixture.api,
      {
        openAgent: () => {
          throw new Error("navigation exploded");
        },
      },
      {
        action: "setup",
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
    if (result.ok) {
      assert.equal(result.promptSent, true);
      assert.equal(result.opened, false);
      assert.equal(result.agentId, "agent_1");
      assert.match(result.message, /do not start a duplicate session/i);
      assert.match(result.message, /agent_1/);
    }
    assert.equal(fixture.sent.length, 1);
  });

  it("reports existing agent id when prompt send fails after create", async () => {
    const fixture = createApi({ failSend: true });
    const result = await launchProjectSession(
      fixture.api,
      { openAgent: () => undefined },
      {
        action: "update",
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

    assert.equal(result.ok, false);
    assert.equal(result.agentId, "agent_1");
    assert.equal(result.created, true);
    assert.equal(result.promptSent, false);
  });
});
