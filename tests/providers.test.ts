import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveUsableProviders } from "../shared/providers";

describe("resolveUsableProviders", () => {
  it("keeps only enabled ready providers with models and prefers default model/mode", () => {
    const usable = resolveUsableProviders({
      entries: [
        {
          provider: "codex",
          status: "ready",
          enabled: true,
          label: "Codex",
          defaultModeId: "default",
          models: [
            { id: "gpt-secondary" },
            { id: "gpt-default", isDefault: true },
          ],
        },
        { provider: "claude", status: "ready", enabled: false, models: [{ id: "sonnet" }] },
        { provider: "pi", status: "unavailable", enabled: true, models: [{ id: "x" }] },
        { provider: "empty", status: "ready", enabled: true, models: [] },
      ],
    });

    assert.deepEqual(usable, [
      {
        provider: "codex",
        label: "Codex",
        model: "gpt-default",
        modeId: "default",
        selection: "codex/gpt-default",
      },
    ]);
  });
});
