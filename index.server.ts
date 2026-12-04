import type { PluginServerContext } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import {
  createDefaultDeps,
  installGlobal,
  readGlobalStatus,
  updateGlobal,
  verifyGlobal,
  type GlobalDeps,
} from "./server/global-pss";
import { defaultGlobalLayout } from "./server/paths";
import {
  globalInstallRpc,
  globalStatusRpc,
  globalUpdateRpc,
  globalVerifyRpc,
} from "./shared/rpc";

export function createPluginServer(server: PluginServerContext, deps?: GlobalDeps) {
  const resolved =
    deps ??
    ({
      ...createDefaultDeps(defaultGlobalLayout()),
      execCommand: async (command, args, options) =>
        execCommand(command, args, {
          cwd: options?.cwd,
          timeout: options?.timeout,
        }),
    } satisfies GlobalDeps);

  server.handle(globalStatusRpc, async () => readGlobalStatus(resolved));
  server.handle(globalVerifyRpc, async () => verifyGlobal(resolved));
  server.handle(globalInstallRpc, async ({ confirmed }) => installGlobal(resolved, confirmed));
  server.handle(globalUpdateRpc, async ({ confirmed }) => updateGlobal(resolved, confirmed));

  return () => {};
}

export default function contribute(server: PluginServerContext) {
  return createPluginServer(server);
}
