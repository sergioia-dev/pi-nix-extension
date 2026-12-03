import assert from "node:assert/strict";
import test from "node:test";

import { parseBuildArgs } from "../lib/build-args.ts";

test("parseBuildArgs defaults empty input to the current flake", () => {
  assert.deepEqual(parseBuildArgs([]), {
    installables: ["."],
    attrs: [],
    extraArgs: [],
  });
  assert.deepEqual(parseBuildArgs(["--dry-run"]).installables, ["."]);
});

test("parseBuildArgs maps installables and boolean flags", () => {
  const parsed = parseBuildArgs(["..#hello", "--dry-run", "--background"]);
  assert.deepEqual(parsed.installables, ["..#hello"]);
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.background, true);
  assert.deepEqual(parsed.extraArgs, []);
});

test("parseBuildArgs reads --out-link values in both forms", () => {
  assert.equal(parseBuildArgs(["..#hello", "--out-link", "result"]).outLink, "result");
  assert.equal(parseBuildArgs(["..#hello", "--out-link=result"]).outLink, "result");
  assert.equal(parseBuildArgs(["..#hello", "-o", "result"]).outLink, "result");
});

test("parseBuildArgs maps file, expr and repeatable attrs", () => {
  assert.deepEqual(parseBuildArgs(["-f", "default.nix", "-A", "hello", "-A", "world"]), {
    installables: [],
    attrs: ["hello", "world"],
    extraArgs: [],
    file: "default.nix",
  });
  assert.deepEqual(parseBuildArgs(["-E", 'import ./default.nix']), {
    installables: [],
    attrs: [],
    extraArgs: [],
    expr: "import ./default.nix",
  });
});

test("parseBuildArgs requires unknown Nix flags after --", () => {
  assert.throws(() => parseBuildArgs(["--max-jobs", "4"]), /Unknown flag --max-jobs/);
  assert.deepEqual(parseBuildArgs(["..#hello", "--", "--keep-going", ".#other"]), {
    installables: ["..#hello"],
    attrs: [],
    extraArgs: ["--keep-going", ".#other"],
  });
});

test("parseBuildArgs rejects conflicting and incomplete arguments", () => {
  assert.throws(
    () => parseBuildArgs(["--file", "default.nix", "..#hello"]),
    /not both/,
  );
  assert.throws(() => parseBuildArgs(["-A", "hello"]), /require a file/);
  assert.throws(() => parseBuildArgs(["--out-link"]), /Missing value for --out-link/);
  assert.throws(() => parseBuildArgs(["-f"]), /Missing value for -f/);
});
