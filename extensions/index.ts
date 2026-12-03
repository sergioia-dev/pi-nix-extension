import { execFile, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type {
  BashOperations,
  ExtensionAPI,
  ExtensionCommandContext,
} from "@earendil-works/pi-coding-agent";
import { createBashTool, createLocalBashOperations } from "@earendil-works/pi-coding-agent";

import {
  mergeNixEnv,
  parseNixArgs,
  parseNulEnv,
  shellQuote,
  splitCommand,
  tokenizeArgs,
} from "../lib/nix.ts";

type ShellKind = "develop" | "shell";

interface ActiveShell {
  kind: ShellKind;
  args: string[];
  env: NodeJS.ProcessEnv;
}

interface RunResult {
  exitCode: number | null;
  error?: unknown;
}

let active: ActiveShell | undefined;

const CAPTURE_TIMEOUT_MS = 5 * 60 * 1000;
const RUN_TIMEOUT_MS = 30 * 60 * 1000;
const MAX_BUFFER = 10 * 1024 * 1024;
const RESERVED_FLAGS: Record<ShellKind, string[]> = {
  develop: ["-c", "--command"],
  shell: ["-c", "--command", "--run"],
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function describeExecError(error: unknown): string {
  if (error && typeof error === "object") {
    const value = error as {
      code?: string | number;
      killed?: boolean;
      signal?: string;
      stderr?: string;
      message?: string;
    };

    if (value.code === "ENOENT") {
      return "nix not found in PATH";
    }
    if (value.killed || value.signal === "SIGTERM") {
      return "Command timed out";
    }

    const detail = (value.stderr || value.message || "").trim();
    const suffix = typeof value.code === "number" ? ` (exit ${value.code})` : "";
    return detail ? `${detail.slice(-2000)}${suffix}` : `Command failed${suffix}`;
  }

  return String(error);
}

function showUsage(ctx: ExtensionCommandContext): void {
  ctx.ui.notify(
    [
      "Usage:",
      "  /nix develop <args> [-- <command>]",
      "  /nix shell <args> [-- <command>]",
      "  /nix <subcommand> <args>",
      "  /nix off",
    ].join("\n"),
    "info",
  );
}

function execFileCapture(
  file: string,
  args: string[],
  cwd: string,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { cwd, timeout: CAPTURE_TIMEOUT_MS, maxBuffer: MAX_BUFFER, encoding: "utf8" },
      (error, stdout, stderr) => {
        if (error) {
          const failure = error as Error & { stderr?: string };
          failure.stderr = stderr;
          reject(failure);
          return;
        }
        resolve({ stdout, stderr });
      },
    );
  });
}

async function captureEnv(
  kind: ShellKind,
  nixArgs: string[],
  cwd: string,
): Promise<NodeJS.ProcessEnv> {
  const dir = mkdtempSync(join(tmpdir(), "pi-nix-"));
  const envFile = join(dir, "env");
  const script = `umask 077; env -0 > ${shellQuote(envFile)}`;

  try {
    if (kind === "develop") {
      await execFileCapture("nix", ["develop", ...nixArgs, "--command", "bash", "-c", script], cwd);
    } else {
      await execFileCapture("nix-shell", [...nixArgs, "--run", script], cwd);
    }

    const env = parseNulEnv(readFileSync(envFile, "utf8"));
    if (!env.PATH) {
      throw new Error("nix did not provide PATH");
    }
    for (const key of ["PWD", "OLDPWD", "SHLVL", "_"]) {
      delete env[key];
    }
    return env;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function findReservedFlag(kind: ShellKind, args: string[]): string | undefined {
  return args.find((arg) =>
    RESERVED_FLAGS[kind].some((flag) => arg === flag || arg.startsWith(`${flag}=`)),
  );
}

function withActiveEnv(operations: BashOperations): BashOperations {
  return {
    exec(command, cwd, options) {
      if (!active) {
        return operations.exec(command, cwd, options);
      }
      return operations.exec(command, cwd, {
        ...options,
        env: mergeNixEnv(options.env ?? process.env, active.env),
      });
    },
  };
}

function runCaptured(
  file: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  ctx: ExtensionCommandContext,
): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { cwd, env, timeout: RUN_TIMEOUT_MS, maxBuffer: MAX_BUFFER, encoding: "utf8" },
      (error, stdout, stderr) => {
        const output = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n");
        if (output) {
          ctx.ui.notify(output.slice(-2000), error ? "error" : "info");
        }
        if (!error) {
          resolve({ exitCode: 0 });
          return;
        }

        const code = (error as { code?: unknown }).code;
        if (typeof code === "number") {
          resolve({ exitCode: code });
          return;
        }
        resolve({ exitCode: null, error });
      },
    );
  });
}

function runCommand(
  file: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  ctx: ExtensionCommandContext,
): Promise<RunResult> {
  if (ctx.mode !== "tui") {
    return runCaptured(file, args, cwd, env, ctx);
  }

  return ctx.ui.custom<RunResult>((tui, _theme, _keybindings, done) => {
    tui.stop();
    process.stdout.write("\x1b[2J\x1b[H");
    const result = spawnSync(file, args, { cwd, env, stdio: "inherit" });
    tui.start();
    tui.requestRender(true);
    done({ exitCode: result.status, error: result.error });
    return { render: () => [], invalidate: () => {} };
  });
}

function reportRun(result: RunResult, ctx: ExtensionCommandContext): void {
  if (result.error) {
    ctx.ui.notify(describeExecError(result.error), "error");
    return;
  }
  if (result.exitCode !== 0) {
    ctx.ui.notify(`Command exited with code ${result.exitCode ?? "unknown"}`, "warning");
  }
}

async function runTail(tail: string, ctx: ExtensionCommandContext): Promise<void> {
  const shell = active;
  if (!shell) {
    return;
  }

  const env = mergeNixEnv(process.env, shell.env);
  const result = await runCommand("bash", ["-c", tail], ctx.cwd, env, ctx);
  reportRun(result, ctx);
}

async function activate(
  kind: ShellKind,
  rest: string,
  ctx: ExtensionCommandContext,
): Promise<void> {
  let parsed;
  try {
    parsed = parseNixArgs(rest);
  } catch (error) {
    ctx.ui.notify(errorMessage(error), "error");
    return;
  }

  const args = kind === "develop" && parsed.args.length === 0 ? ["."] : parsed.args;
  const reserved = findReservedFlag(kind, args);
  if (reserved) {
    ctx.ui.notify(
      `nix ${kind} reserves ${reserved}; use: /nix ${kind} ${args.join(" ")} -- <command>`,
      "error",
    );
    return;
  }

  const label = kind === "develop" ? "nix develop" : "nix-shell";
  const shownArgs = args.join(" ") || "(default)";
  ctx.ui.notify(`Entering ${label} ${shownArgs} ...`, "info");

  try {
    const env = await captureEnv(kind, args, ctx.cwd);
    active = { kind, args, env };
    ctx.ui.notify(`Nix ${kind} active: ${shownArgs}`, "info");
  } catch (error) {
    ctx.ui.notify(`Failed to enter ${label}: ${describeExecError(error)}`, "error");
    return;
  }

  if (parsed.tail) {
    await runTail(parsed.tail, ctx);
  }
}

async function runPassThrough(
  subcommand: string,
  rest: string,
  ctx: ExtensionCommandContext,
): Promise<void> {
  let args;
  try {
    args = tokenizeArgs(rest);
  } catch (error) {
    ctx.ui.notify(errorMessage(error), "error");
    return;
  }

  const result = await runCommand("nix", [subcommand, ...args], ctx.cwd, process.env, ctx);
  reportRun(result, ctx);
}

export default function piNix(pi: ExtensionAPI): void {
  pi.on("session_start", (_event, ctx) => {
    const settings = pi.getSettings();
    pi.registerTool(
      createBashTool(ctx.cwd, {
        shellPath: settings.shellPath ?? undefined,
        commandPrefix: settings.shellCommandPrefix ?? undefined,
        spawnHook: (spawnContext) =>
          active
            ? { ...spawnContext, env: mergeNixEnv(spawnContext.env, active.env) }
            : spawnContext,
      }),
    );
  });

  pi.on("session_shutdown", () => {
    active = undefined;
  });

  pi.on("user_bash", () => {
    if (!active) {
      return;
    }

    const settings = pi.getSettings();
    const operations = createLocalBashOperations({
      shellPath: settings.shellPath ?? undefined,
    });
    return { operations: withActiveEnv(operations) };
  });

  pi.registerCommand("nix", {
    description: "Enter a nix develop/nix-shell environment or run a nix subcommand",
    handler: async (argumentString, ctx) => {
      let parsed;
      try {
        parsed = splitCommand(argumentString);
      } catch (error) {
        ctx.ui.notify(errorMessage(error), "error");
        return;
      }

      const { subcommand, rest } = parsed;
      if (!subcommand) {
        showUsage(ctx);
        return;
      }

      if (subcommand === "off") {
        active = undefined;
        ctx.ui.notify("Nix shell disabled", "info");
        return;
      }

      if (subcommand === "develop" || subcommand === "shell") {
        await activate(subcommand, rest, ctx);
        return;
      }

      await runPassThrough(subcommand, rest, ctx);
    },
  });
}
