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
import type { ProjectAction } from "../shared/prompts";
import { PLUGIN_VERSION, PSS_COMMIT, PSS_RELEASE } from "../shared/pss-pin";
import {
  globalInstallRpc,
  globalStatusRpc,
  globalUpdateRpc,
  globalVerifyRpc,
  type GlobalStatus,
} from "../shared/rpc";
import { launchProjectSession } from "../shared/session";

type ConfirmKind = "install" | "update" | null;

const unsetValue = "";

function statusSummary(status: GlobalStatus | undefined, pending: boolean, error: boolean): string {
  if (pending) return "Checking Global Management Skill…";
  if (error) return "Could not read Global status from this host.";
  if (!status) return "No status yet.";
  if (status.status === "missing") return "Not installed.";
  if (status.status === "installed") {
    if (status.matchesPin) return `Installed · pinned ${status.pin.release} · ${status.pin.commit.slice(0, 12)}`;
    if (status.updateEligible) return `Installed · known revision · sync to ${status.pin.release} available`;
    return "Installed · local/custom content (Update blocked)";
  }
  if (status.status === "conflict") return "Conflict at install target.";
  return status.message;
}

function globalGuidance(status: GlobalStatus | undefined): string | null {
  if (!status) return null;
  if (status.status === "missing") {
    return "Global Management Skill is missing. Install places the pinned Skill into ~/.agents/skills/. This is static host install — not Project Agent Runtime verification.";
  }
  if (status.status === "installed" && status.matchesPin) {
    return "Global Verify checks inventory and SHA-256 against the supported pin. It is not provider runtime discovery or Project Skills verification.";
  }
  if (status.status === "installed" && status.updateEligible) {
    return "Update synchronizes a known Global revision (including v1.0.0 two-file installs) to the pinned three-file release after backup. It does not follow latest upstream.";
  }
  if (status.status === "installed" && status.localEditsDetected) {
    return "Installed content does not match a known revision. Do not overwrite blindly — back up, compare hashes, and resolve custom changes manually before any sync.";
  }
  if (status.status === "conflict") {
    return `Filesystem conflict at ${status.targetPath}. Resolve symlink/extra-file issues safely before Install or Update. ${status.details?.join(" ") ?? ""}`.trim();
  }
  if (status.status === "error") {
    return status.message;
  }
  return null;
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

  const [projectId, setProjectId] = useState<string>(unsetValue);
  const [providerKey, setProviderKey] = useState<string>(unsetValue);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [projectBusy, setProjectBusy] = useState<ProjectAction | null>(null);
  const [lastMessage, setLastMessage] = useState("");

  const selectedProject = useMemo(() => {
    if (!projectId) return null;
    return (projectsQuery.data ?? []).find((project) => project.projectId === projectId) ?? null;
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
  const selectedProvider: UsableProvider | null = providerKey
    ? (providers.find((entry) => entry.selection === providerKey) ?? null)
    : null;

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
      toast.error("Select a project explicitly before running a project action.");
      return;
    }
    if (!selectedProvider) {
      toast.error("Select a provider explicitly before running a project action.");
      return;
    }
    const status = statusQuery.data;
    if (status?.status === "missing" || status?.status === "conflict" || status?.status === "error") {
      toast.show("Global Management Skill is missing or unavailable. Project sessions can still start; report Global availability in the agent output.", {
        variant: "warning",
      });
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
      if (result.ok) toast.show(result.message, { variant: result.opened ? "success" : "warning" });
      else toast.error(result.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastMessage(message);
      toast.error(message);
    } finally {
      setProjectBusy(null);
    }
  }

  const projectOptions = [
    { value: unsetValue, label: "Select a project…" },
    ...(projectsQuery.data ?? []).map((project) => ({
      value: project.projectId,
      label: project.projectCustomName || project.projectDisplayName,
    })),
  ];

  const providerOptions = [
    { value: unsetValue, label: "Select a provider…" },
    ...providers.map((provider) => ({
      value: provider.selection,
      label: `${provider.label} · ${provider.model}`,
    })),
  ];

  const status = statusQuery.data;
  const busy = globalBusy || projectBusy !== null;
  const guidance = globalGuidance(status);
  const showInstall = status?.status === "missing";
  const showVerify = status?.status === "installed" && status.matchesPin;
  const showUpdate =
    status?.status === "installed" && status.updateEligible && !status.localEditsDetected && !status.matchesPin;
  const showWarning =
    status?.status === "conflict" ||
    status?.status === "error" ||
    status?.status === "missing" ||
    (status?.status === "installed" && status.localEditsDetected);

  const installedRevisionHint =
    status?.status === "installed"
      ? status.matchesPin
        ? `matched ${status.pin.release}`
        : status.matchedKnownRevision
          ? `matched ${status.matchedKnownRevision}`
          : "unknown/custom"
      : status?.status === "missing"
        ? "not installed"
        : null;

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
          Project Agent Sessions for manage/verify. Global controls are static host checks — not the same as runtime verification.
        </Text>
      </View>

      <SettingsSection title="Project Management">
        <SettingsCard>
          {projectsQuery.isPending && <SettingsRow label="Projects" hint="Loading…" />}
          {projectsQuery.isError && (
            <SettingsRow label="Projects" hint="Could not list Paseo projects on this host." />
          )}
          {!projectsQuery.isPending && !projectsQuery.isError && (projectsQuery.data?.length ?? 0) === 0 && (
            <SettingsRow label="Projects" hint="No projects registered on this host." />
          )}
          {(projectsQuery.data?.length ?? 0) > 0 && (
            <SettingsSelect
              label="Project"
              hint={selectedProject?.projectRootPath ?? "Choose a project explicitly"}
              value={projectId}
              options={projectOptions}
              onValueChange={(value) => {
                setProjectId(value);
                setProviderKey(unsetValue);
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
          {selectedProject && !providersQuery.isPending && !providersQuery.isError && providers.length === 0 && (
            <SettingsRow label="Provider" hint="No enabled ready provider with a model." />
          )}
          {selectedProject && providers.length > 0 && (
            <SettingsSelect
              label="Provider"
              hint={
                selectedProvider
                  ? selectedProvider.modeId
                    ? `Default model/mode: ${selectedProvider.selection} · ${selectedProvider.modeId}`
                    : `Default model: ${selectedProvider.selection}`
                  : "Choose a provider explicitly"
              }
              value={providerKey}
              options={providerOptions}
              onValueChange={setProviderKey}
              disabled={busy}
            />
          )}

          <SettingsAction
            label="Manage Project Skills"
            hint="Opens one new Agent Session. Initial analysis is read-only; Skill changes need explicit approval."
            actionLabel={projectBusy === "manage" ? "Starting…" : "Manage"}
            disabled={busy || !selectedProject || !selectedProvider}
            onPress={() => void runProjectAction("manage")}
          />
          <SettingsAction
            label="Verify Project Skills"
            hint="Opens one new read-only Agent Session for runtime verification (PASS/PARTIAL/FAIL/UNVERIFIED/NOT APPLICABLE). Not Global checksum Verify."
            actionLabel={projectBusy === "verify-project-skills" ? "Starting…" : "Verify"}
            disabled={busy || !selectedProject || !selectedProvider}
            onPress={() => void runProjectAction("verify-project-skills")}
          />
          <SettingsAction
            label="Scan Tools & External Skills"
            hint="Opens one new read-only Agent Session that scans tools and Skills outside .agents/ (Core v1.1.0+). Ends with an approval question; nothing is written."
            actionLabel={projectBusy === "scan-tools" ? "Starting…" : "Scan"}
            disabled={busy || !selectedProject || !selectedProvider}
            onPress={() => void runProjectAction("scan-tools")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Global Management Skill">
        <SettingsCard>
          <SettingsRow
            label="Static status"
            hint={statusSummary(status, statusQuery.isPending, statusQuery.isError)}
          />
          {guidance ? <SettingsRow label="About this action" hint={guidance} /> : null}
          {showWarning ? (
            <SettingsRow
              label="Warning"
              hint={
                status?.status === "missing"
                  ? "Global Management Skill is not installed. Project Verify can still run and must report Global availability accurately."
                  : status?.status === "conflict"
                    ? status.message
                    : status?.status === "error"
                      ? status.message
                      : "Unknown or customized Global content detected. Prefer Verify/manual review; Update stays blocked."
              }
            />
          ) : null}
          {showInstall ? (
            <SettingsAction
              label="Install"
              hint={`Install the pinned Global Management Skill only (three-file ${PSS_RELEASE} package).`}
              actionLabel="Install…"
              disabled={busy}
              onPress={() => setConfirm("install")}
            />
          ) : null}
          {showVerify ? (
            <SettingsAction
              label="Verify"
              hint="Read-only Global inventory and checksum check (static). Not Project Agent Runtime verification."
              actionLabel={globalBusy ? "Working…" : "Verify"}
              disabled={busy}
              onPress={() => void runVerify()}
            />
          ) : null}
          {showUpdate ? (
            <SettingsAction
              label="Update"
              hint={`Sync a known Global revision to pinned ${PSS_RELEASE} after backup. Confirmation required.`}
              actionLabel="Update…"
              disabled={busy}
              onPress={() => setConfirm("update")}
            />
          ) : null}
        </SettingsCard>
      </SettingsSection>

      {lastMessage ? (
        <Text selectable style={{ color: theme.colors.foregroundMuted }}>
          {lastMessage}
        </Text>
      ) : null}

      <View style={{ gap: 4, paddingTop: compact ? 8 : 12, opacity: 0.85 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          PSS Core supported: {status?.pin.release ?? PSS_RELEASE} ({(status?.pin.commit ?? PSS_COMMIT).slice(0, 12)})
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          PSS Manager: {PLUGIN_VERSION}
        </Text>
        {installedRevisionHint ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
            Global revision: {installedRevisionHint}
          </Text>
        ) : null}
      </View>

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
                ? `This installs the pinned manage-project-skills files (${PSS_RELEASE}, three files) into ~/.agents/skills/. Existing targets are never overwritten. Project Skills are not installed by this action.`
                : `This backs up the current known Global skill revision, then syncs it to pinned PSS ${PSS_RELEASE} (three-file package, not latest upstream). Local/custom content is blocked.`}
            </Text>
            <Text style={{ color: theme.colors.foregroundMuted }}>
              Pin: {status?.pin.release ?? PSS_RELEASE} @ {(status?.pin.commit ?? PSS_COMMIT).slice(0, 12)}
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
