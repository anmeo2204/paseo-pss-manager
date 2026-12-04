import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { usePaseo, useRpc } from "@getpaseo/plugin/client";
import {
  Modal,
  ScrollView,
  SettingsAction,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { resolveUsableProviders, type UsableProvider } from "../shared/providers";
import { projectActions, type ProjectAction } from "../shared/prompts";
import {
  globalInstallRpc,
  globalStatusRpc,
  globalUpdateRpc,
  globalVerifyRpc,
  type GlobalStatus,
} from "../shared/rpc";
import { launchProjectSession } from "../shared/session";

type ConfirmKind = "install" | "update" | null;

const actionLabels: Record<ProjectAction, string> = {
  scan: "Scan Project",
  setup: "Setup PSS",
  verify: "Verify PSS",
  update: "Update PSS",
};

function statusSummary(status: GlobalStatus | undefined, pending: boolean, error: boolean): string {
  if (pending) return "Checking Global Management Skill…";
  if (error) return "Could not read Global status from this host.";
  if (!status) return "No status yet.";
  if (status.status === "missing") return "Not installed.";
  if (status.status === "installed") {
    return status.matchesPin
      ? `Installed · ${status.pin.release} · ${status.pin.commit.slice(0, 12)}`
      : `Installed · differs from ${status.pin.release} pin`;
  }
  if (status.status === "conflict") return "Conflict at install target.";
  return status.message;
}

export function MainScreen({ theme, host, layout, navigation }: PluginScreenProps) {
  const paseo = usePaseo();
  const toast = useToast();
  const compact = layout.compact;
  const pad = compact ? 16 : 24;

  const getStatus = useRpc(globalStatusRpc);
  const verifyGlobal = useRpc(globalVerifyRpc);
  const installGlobal = useRpc(globalInstallRpc);
  const updateGlobal = useRpc(globalUpdateRpc);

  const statusQuery = useQuery({
    queryKey: ["pss-manager", "global-status", host.id],
    queryFn: () => getStatus({}),
    retry: false,
  });

  const projectsQuery = useQuery({
    queryKey: ["pss-manager", "projects", host.id],
    queryFn: async () => (await paseo.projects.list()).projects,
    retry: false,
  });

  const [projectId, setProjectId] = useState<string>("");
  const [providerKey, setProviderKey] = useState<string>("");
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [projectBusy, setProjectBusy] = useState<ProjectAction | null>(null);
  const [lastMessage, setLastMessage] = useState("");

  const selectedProject = useMemo(() => {
    const projects = projectsQuery.data ?? [];
    return projects.find((project) => project.projectId === projectId) ?? projects[0] ?? null;
  }, [projectsQuery.data, projectId]);

  const providersQuery = useQuery({
    queryKey: ["pss-manager", "providers", host.id, selectedProject?.projectRootPath ?? ""],
    enabled: Boolean(selectedProject?.projectRootPath),
    queryFn: async () => {
      const snapshot = await paseo.providers.waitForReady({
        cwd: selectedProject!.projectRootPath,
        timeoutMs: 60_000,
      });
      return resolveUsableProviders(snapshot);
    },
    retry: false,
  });

  const providers = providersQuery.data ?? [];
  const selectedProvider: UsableProvider | null =
    providers.find((entry) => entry.selection === providerKey) ?? providers[0] ?? null;

  async function runVerify() {
    if (globalBusy) return;
    setGlobalBusy(true);
    setLastMessage("");
    try {
      const result = await verifyGlobal({});
      setLastMessage(result.message);
      if (result.ok) toast.show(result.message, { variant: "success" });
      else toast.error(result.message);
      await statusQuery.refetch();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastMessage(message);
      toast.error(message);
    } finally {
      setGlobalBusy(false);
    }
  }

  async function runConfirmed(kind: "install" | "update") {
    if (globalBusy) return;
    setConfirm(null);
    setGlobalBusy(true);
    setLastMessage("");
    try {
      const result =
        kind === "install" ? await installGlobal({ confirmed: true }) : await updateGlobal({ confirmed: true });
      setLastMessage(result.message);
      if (result.ok) toast.show(result.message, { variant: "success" });
      else toast.error(result.message);
      await statusQuery.refetch();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastMessage(message);
      toast.error(message);
    } finally {
      setGlobalBusy(false);
    }
  }

  async function runProjectAction(action: ProjectAction) {
    if (projectBusy) return;
    if (!selectedProject) {
      toast.error("Choose a project first.");
      return;
    }
    if (!selectedProvider) {
      toast.error("No usable provider is ready for this project.");
      return;
    }
    setProjectBusy(action);
    setLastMessage("");
    try {
      const result = await launchProjectSession(paseo, navigation, {
        action,
        projectRootPath: selectedProject.projectRootPath,
        provider: selectedProvider,
      });
      setLastMessage(result.message);
      if (result.ok) toast.show(result.message, { variant: "success" });
      else toast.error(result.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastMessage(message);
      toast.error(message);
    } finally {
      setProjectBusy(null);
    }
  }

  const projectOptions = (projectsQuery.data ?? []).map((project) => ({
    value: project.projectId,
    label: project.projectCustomName || project.projectDisplayName,
  }));

  const providerOptions = providers.map((provider) => ({
    value: provider.selection,
    label: `${provider.label} · ${provider.model}`,
  }));

  const status = statusQuery.data;
  const busy = globalBusy || projectBusy !== null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{ padding: pad, gap: compact ? 16 : 20 }}
    >
      <View style={{ gap: 4 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: compact ? 22 : 26, fontWeight: "600" }}>
          PSS Manager
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted }}>
          Global Management Skill and project sessions for PSS {status?.pin.release ?? "v1.0.0"}.
        </Text>
      </View>

      <SettingsSection title="Global PSS">
        <SettingsCard>
          <SettingsRow
            label="Installation"
            hint={statusSummary(status, statusQuery.isPending, statusQuery.isError)}
          />
          {status?.status === "installed" && (
            <SettingsRow label="Pin" hint={`${status.pin.release} · ${status.pin.commit.slice(0, 12)}`} />
          )}
          {status && status.status !== "missing" && <SettingsRow label="Notes" hint={status.message} />}
          <SettingsAction
            label="Verify"
            hint="Read-only checksum and inventory check. Not runtime provider verification."
            actionLabel={globalBusy ? "Working…" : "Verify"}
            disabled={busy}
            onPress={() => void runVerify()}
          />
          <SettingsAction
            label="Install"
            hint="Install pinned manage-project-skills into ~/.agents/skills/. Confirmation required."
            actionLabel="Install…"
            disabled={busy || status?.status === "installed"}
            onPress={() => setConfirm("install")}
          />
          <SettingsAction
            label="Update"
            hint="Replace the Global skill with the pinned release after backup. Refuses inventory conflicts."
            actionLabel="Update…"
            disabled={busy || status?.status === "missing"}
            onPress={() => setConfirm("update")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Project PSS">
        <SettingsCard>
          {projectsQuery.isPending && <SettingsRow label="Projects" hint="Loading…" />}
          {projectsQuery.isError && (
            <SettingsRow label="Projects" hint="Could not list Paseo projects on this host." />
          )}
          {!projectsQuery.isPending && !projectsQuery.isError && projectOptions.length === 0 && (
            <SettingsRow label="Projects" hint="No projects registered on this host." />
          )}
          {projectOptions.length > 0 && (
            <SettingsSelect
              label="Project"
              hint={selectedProject?.projectRootPath ?? "Select a project root"}
              value={selectedProject?.projectId ?? projectOptions[0]!.value}
              options={projectOptions}
              onValueChange={(value) => {
                setProjectId(value);
                setProviderKey("");
              }}
              disabled={busy}
            />
          )}

          {selectedProject && providersQuery.isPending && (
            <SettingsRow label="Provider" hint="Discovering ready providers…" />
          )}
          {selectedProject && providersQuery.isError && (
            <SettingsRow label="Provider" hint="Could not list providers for this project." />
          )}
          {selectedProject && !providersQuery.isPending && !providersQuery.isError && providerOptions.length === 0 && (
            <SettingsRow label="Provider" hint="No enabled ready provider with a model." />
          )}
          {providerOptions.length > 0 && (
            <SettingsSelect
              label="Provider"
              hint={
                selectedProvider?.modeId
                  ? `Default model/mode: ${selectedProvider.selection} · ${selectedProvider.modeId}`
                  : `Default model: ${selectedProvider?.selection ?? ""}`
              }
              value={selectedProvider?.selection ?? providerOptions[0]!.value}
              options={providerOptions}
              onValueChange={setProviderKey}
              disabled={busy}
            />
          )}

          {projectActions.map((action) => (
            <SettingsAction
              key={action}
              label={actionLabels[action]}
              hint={
                action === "scan" || action === "verify"
                  ? "Launches a read-only agent session in the project directory."
                  : "Launches an agent session that must ask before writing project files."
              }
              actionLabel={projectBusy === action ? "Starting…" : "Run"}
              disabled={busy || !selectedProject || !selectedProvider}
              onPress={() => void runProjectAction(action)}
            />
          ))}
        </SettingsCard>
      </SettingsSection>

      {lastMessage ? (
        <Text selectable style={{ color: theme.colors.foregroundMuted }}>
          {lastMessage}
        </Text>
      ) : null}

      <Modal
        title={confirm === "install" ? "Install Global PSS?" : "Update Global PSS?"}
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <Modal.Content>
          <View style={{ gap: 12 }}>
            <Text style={{ color: theme.colors.foreground }}>
              {confirm === "install"
                ? "This installs the pinned manage-project-skills files into ~/.agents/skills/. Existing targets are never overwritten."
                : "This backs up the current Global skill outside discovery paths, then replaces it with the pinned release. Local edits block the update."}
            </Text>
            <Text style={{ color: theme.colors.foregroundMuted }}>
              Pin: {status?.pin.release ?? "v1.0.0"} @ {(status?.pin.commit ?? "b5b0c7013783a7528e2e1749dad4317da9c68e59").slice(0, 12)}
            </Text>
            <View style={{ flexDirection: "row", gap: 12, justifyContent: "flex-end" }}>
              <Pressable onPress={() => setConfirm(null)} disabled={globalBusy}>
                <Text style={{ color: theme.colors.foregroundMuted }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => confirm && void runConfirmed(confirm)} disabled={globalBusy || !confirm}>
                <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>
                  {confirm === "install" ? "Confirm Install" : "Confirm Update"}
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal.Content>
      </Modal>
    </ScrollView>
  );
}
