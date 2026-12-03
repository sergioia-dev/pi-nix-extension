import assert from "node:assert/strict";
import test from "node:test";

import { parseBuildArgs } from "../lib/build-args.ts";
import { buildCommand } from "../vendor/pi-nix-build/tools/build-command.ts";

test("flake installables map to nix build with JSON output", () => {
  const command = buildCommand(parseBuildArgs(["..#hello"]));
  assert.equal(command.program, "nix");
  assert.equal(command.title, "nix build");
  assert.deepEqual(command.args, ["build", "..#hello", "--json", "--no-link"]);
});

test("dry-run and out-link are propagated", () => {
  const command = buildCommand(parseBuildArgs(["..#hello", "--dry-run", "--out-link", "result"]));
  assert.deepEqual(command.args, [
    "build",
    "..#hello",
    "--json",
    "--out-link",
    "result",
    "--dry-run",
  ]);
  assert.equal(command.dryRun, true);
});

test("file and attrs map to the legacy nix-build command", () => {
  const command = buildCommand(parseBuildArgs(["-f", "default.nix", "-A", "hello"]));
  assert.equal(command.program, "nix-build");
  assert.equal(command.title, "nix-build");
  assert.deepEqual(command.args, ["default.nix", "-A", "hello", "--no-out-link"]);
});

test("legacy expr maps to nix-build with -E", () => {
  const command = buildCommand(parseBuildArgs(["-E", "import ./default.nix"]));
  assert.deepEqual(command.args, ["-E", "import ./default.nix", "--no-out-link"]);
});
