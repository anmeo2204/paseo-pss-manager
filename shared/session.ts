import { projectActionTitles, promptTemplates, type ProjectAction } from "./prompts";
import type { UsableProvider } from "./providers";

export type SessionLaunchInput = {
  action: ProjectAction;
  projectRootPath: string;
  provider: UsableProvider;
};

export type SessionLaunchResult =
  | {
      ok: true;
      agentId: string;
      workspaceId: string | null;
      created: true;
      promptSent: true;
      opened: boolean;
      message: string;
    }
  | {
      ok: false;
      agentId?: string;
      created?: boolean;
      promptSent?: boolean;
      opened?: boolean;
      message: string;
    };

export type SessionLauncherApi = {
  workspaces: {
    open: (cwd: string) => Promise<{
      id: string;
      directory: string | null;
      agents: {
        create: (options: {
          config: { provider: string; modeId?: string };
          title: string;
          labels?: Record<string, string>;
        }) => Promise<{
          id: string;
          workspaceId: string | null;
          cwd: string | null;
          current: () => { cwd?: string | null; provider?: string | null; currentModeId?: string | null } | null;
          refresh: () => Promise<{ agent: { cwd?: string | null; provider?: string | null; currentModeId?: string | null } } | null>;
          send: (text: string) => Promise<void>;
          archive: () => Promise<unknown>;
        }>;
      };
    }>;
  };
};

export type SessionNavigation = {
  openAgent?: (input: { agentId: string; focusHost?: boolean }) => void;
} | undefined;

type AgentHandle = Awaited<
  ReturnType<Awaited<ReturnType<SessionLauncherApi["workspaces"]["open"]>>["agents"]["create"]>
>;

/**
 * One click → one new native Agent Session in the selected project with the selected provider.
 * No session database, resume engine, or orchestration layer. No silent retry after uncertain create/send.
 */
export async function launchProjectSession(
  paseo: SessionLauncherApi,
  navigation: SessionNavigation,
  input: SessionLaunchInput,
): Promise<SessionLaunchResult> {
  const title = projectActionTitles[input.action];
  const prompt = promptTemplates[input.action];
  let handle: AgentHandle | undefined;
  let created = false;
  let promptSent = false;

  try {
    const workspace = await paseo.workspaces.open(input.projectRootPath);
    handle = await workspace.agents.create({
      config: {
        provider: input.provider.selection,
        ...(input.provider.modeId ? { modeId: input.provider.modeId } : {}),
      },
      title,
      labels: {
        "paseo-pss-manager.action": input.action,
        "paseo-pss-manager.project": input.projectRootPath,
      },
    });
    created = true;

    const current = handle.current() ?? (await handle.refresh())?.agent ?? null;
    if (
      !current ||
      current.cwd !== input.projectRootPath ||
      current.provider !== input.provider.provider ||
      (input.provider.modeId !== undefined && current.currentModeId !== input.provider.modeId)
    ) {
      await handle.archive().catch(() => undefined);
      return {
        ok: false,
        agentId: handle.id,
        created: true,
        promptSent: false,
        message: "Session did not open in the selected project with the chosen provider/mode. No prompt was sent.",
      };
    }

    await handle.send(prompt);
    promptSent = true;

    let opened = false;
    if (typeof navigation?.openAgent === "function") {
      try {
        navigation.openAgent({ agentId: handle.id, focusHost: true });
        opened = true;
      } catch (error) {
        return {
          ok: true,
          agentId: handle.id,
          workspaceId: handle.workspaceId,
          created: true,
          promptSent: true,
          opened: false,
          message: `${title} session started (agent ${handle.id}) and the prompt was sent, but opening the session UI failed (${error instanceof Error ? error.message : String(error)}). Open that existing agent from the Paseo agent list — do not start a duplicate session.`,
        };
      }
    }

    return {
      ok: true,
      agentId: handle.id,
      workspaceId: handle.workspaceId,
      created: true,
      promptSent: true,
      opened,
      message: opened
        ? `${title} session started and opened.`
        : `${title} session started (agent ${handle.id}) and the prompt was sent. Open that existing agent from the Paseo agent list — do not start a duplicate session.`,
    };
  } catch (error) {
    if (promptSent && handle) {
      return {
        ok: true,
        agentId: handle.id,
        workspaceId: handle.workspaceId,
        created: true,
        promptSent: true,
        opened: false,
        message: `${title} session started (agent ${handle.id}) and the prompt was sent, but a later step failed (${error instanceof Error ? error.message : String(error)}). Open that existing agent from the Paseo agent list — do not start a duplicate session.`,
      };
    }
    if (created && handle) {
      return {
        ok: false,
        agentId: handle.id,
        created: true,
        promptSent: false,
        message: `Session created (agent ${handle.id}), but sending the prompt failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    return {
      ok: false,
      created: false,
      promptSent: false,
      message: `Could not create the session: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
