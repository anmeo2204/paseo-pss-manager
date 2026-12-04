export type ProviderSnapshotLike = {
  entries?: readonly {
    provider: string;
    status: string;
    enabled: boolean;
    label?: string;
    defaultModeId?: string | null;
    models?: readonly { id: string; isDefault?: boolean }[];
    modes?: readonly { id: string; label?: string }[];
  }[];
};

export type UsableProvider = {
  provider: string;
  label: string;
  model: string;
  modeId?: string;
  selection: string;
};

/** Keep only enabled, ready providers that expose at least one model. */
export function resolveUsableProviders(snapshot: ProviderSnapshotLike): UsableProvider[] {
  const usable: UsableProvider[] = [];
  for (const entry of snapshot.entries ?? []) {
    if (!entry.enabled || entry.status !== "ready") continue;
    const model = entry.models?.find((item) => item.isDefault)?.id ?? entry.models?.[0]?.id;
    if (!model) continue;
    const modeId = entry.defaultModeId ?? undefined;
    usable.push({
      provider: entry.provider,
      label: entry.label || entry.provider,
      model,
      ...(modeId ? { modeId } : {}),
      selection: `${entry.provider}/${model}`,
    });
  }
  return usable;
}
