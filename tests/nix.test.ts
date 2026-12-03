import assert from "node:assert/strict";
import test from "node:test";

import {
  mergeNixEnv,
  parseNixArgs,
  parseNulEnv,
  shellQuote,
  splitCommand,
  tokenizeArgs,
} from "../lib/nix.ts";

test("splitCommand extracts a quoted subcommand and leaves the rest raw", () => {
  assert.deepEqual(splitCommand("develop .#x"), { subcommand: "develop", rest: ".#x" });
  assert.deepEqual(splitCommand("shell -p a b"), { subcommand: "shell", rest: "-p a b" });
  assert.deepEqual(splitCommand("build .#x"), { subcommand: "build", rest: ".#x" });
  assert.deepEqual(splitCommand("off"), { subcommand: "off", rest: "" });
  assert.deepEqual(splitCommand("  develop   .#x"), { subcommand: "develop", rest: ".#x" });
  assert.deepEqual(splitCommand('"develop" .#x'), { subcommand: "develop", rest: ".#x" });
  assert.deepEqual(splitCommand(""), { subcommand: "", rest: "" });
  assert.deepEqual(splitCommand("   "), { subcommand: "", rest: "" });
});

test("splitCommand only scans the first word", () => {
  assert.deepEqual(splitCommand('develop .#x -- echo "hi'), {
    subcommand: "develop",
    rest: '.#x -- echo "hi',
  });
});

test("splitCommand rejects an unterminated first word", () => {
  assert.throws(() => splitCommand('"develop .#x'), /Unterminated quote/);
});

test("tokenizeArgs handles quotes, escapes, empty arguments, and separators", () => {
  assert.deepEqual(tokenizeArgs("a b"), ["a", "b"]);
  assert.deepEqual(tokenizeArgs(`a "b c" 'd e'`), ["a", "b c", "d e"]);
  assert.deepEqual(tokenizeArgs("a\\ b"), ["a b"]);
  assert.deepEqual(tokenizeArgs('a "" b'), ["a", "", "b"]);
  assert.deepEqual(tokenizeArgs("build .#x -- --foo"), ["build", ".#x", "--", "--foo"]);
  assert.deepEqual(tokenizeArgs("a -- b -- c"), ["a", "--", "b", "--", "c"]);
  assert.deepEqual(tokenizeArgs("   "), []);
});

test("tokenizeArgs rejects unterminated quotes", () => {
  assert.throws(() => tokenizeArgs(`a "b`), /Unterminated quote/);
});

test("parseNixArgs splits the first unquoted double dash into args and tail", () => {
  assert.deepEqual(parseNixArgs(""), { args: [], tail: "" });
  assert.deepEqual(parseNixArgs(".#x"), { args: [".#x"], tail: "" });
  assert.deepEqual(parseNixArgs("-p hello"), { args: ["-p", "hello"], tail: "" });
  assert.deepEqual(parseNixArgs(".#x -- echo hi"), { args: [".#x"], tail: "echo hi" });
  assert.deepEqual(parseNixArgs("-- echo hi"), { args: [], tail: "echo hi" });
  assert.deepEqual(parseNixArgs('.#x -- echo "--"'), { args: [".#x"], tail: 'echo "--"' });
  assert.deepEqual(parseNixArgs(".#x -- --foo"), { args: [".#x"], tail: "--foo" });
  assert.deepEqual(parseNixArgs('.#x "--" echo'), { args: [".#x", "--", "echo"], tail: "" });
  assert.deepEqual(parseNixArgs(".#x --"), { args: [".#x"], tail: "" });
  assert.deepEqual(parseNixArgs("--"), { args: [], tail: "" });
});

test("parseNixArgs rejects unterminated quotes in the activation arguments", () => {
  assert.throws(() => parseNixArgs(`.#x "unterminated`), /Unterminated quote/);
});

test("parseNulEnv ignores malformed entries and preserves equals signs", () => {
  assert.deepEqual(parseNulEnv(""), {});
  assert.deepEqual(parseNulEnv("A=1\0B=x=y\0"), { A: "1", B: "x=y" });
  assert.deepEqual(parseNulEnv("A=1\0BAD\0B=2"), { A: "1", B: "2" });
  assert.deepEqual(parseNulEnv("=x\0A="), { A: "" });
});

test("mergeNixEnv lets nix values win but preserves PI_ variables", () => {
  assert.deepEqual(
    mergeNixEnv(
      { PATH: "/base", PI_MODEL: "model", FOO: "base", KEEP: "1" },
      { PATH: "/nix", PI_MODEL: "nix", FOO: "nix", NEW: "2" },
    ),
    { PATH: "/nix", PI_MODEL: "model", FOO: "nix", KEEP: "1", NEW: "2" },
  );
});

test("shellQuote quotes values safely", () => {
  assert.equal(shellQuote("/tmp/x"), "'/tmp/x'");
  assert.equal(shellQuote("a'b"), `'a'\\''b'`);
  assert.equal(shellQuote(""), "''");
});
