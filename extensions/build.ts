import { randomUUID } from "node:crypto";

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";

import { parseBuildArgs } from "../lib/build-args.ts";
import nixBuild from "../vendor/pi-nix-build/index.ts";
import { buildCommand } from "../vendor/pi-nix-build/tools/build-command.ts";
import { executeNixCommand } from "../vendor/pi-nix-build/tools/run-tool.ts";

const MAX_NOTIFY_CHARS = 4_000;

export interface BuildBridge {
  run(rest: string[], ctx: ExtensionCommandContext): Promise<void>;
}

export function createBuildBridge(pi: ExtensionAPI): BuildBridge {
  const runtime = nixBuild(pi);

  return {
    async run(rest, ctx) {
      try {
        const params = parseBuildArgs(rest);
        const command = buildCommand(params);
        const result = await executeNixCommand(
          command,
          { background: params.background },
          `nix-build-${randomUUID()}`,
          ctx.signal,
          undefined,
          ctx,
          runtime.widget,
          runtime.jobs,
          runtime.sessionDrvs,
          runtime.runs,
        );
        const text = result.content
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n");
        const truncated =
          text.length > MAX_NOTIFY_CHARS
            ? `${text.slice(0, MAX_NOTIFY_CHARS)}\n… (truncated)`
            : text;
        ctx.ui.notify(truncated || command.title, result.isError ? "error" : "info");
      } catch (error) {
        ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
      }
    },
  };
}
