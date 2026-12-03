import assert from "node:assert/strict";
import test from "node:test";

import { progressPhase, stripAnsi, takeProgressLines } from "../lib/progress.ts";

test("stripAnsi removes escape sequences and control characters", () => {
  assert.equal(stripAnsi("\x1b[1;32mcopying path\x1b[0m"), "copying path");
  assert.equal(stripAnsi("\x1b[2Kbuilding"), "building");
  assert.equal(stripAnsi("bell\x07"), "bell");
  assert.equal(stripAnsi("plain text"), "plain text");
});

test("takeProgressLines splits on carriage returns and newlines", () => {
  assert.deepEqual(takeProgressLines("", "a\rb\r\nc\nd"), {
    lines: ["a", "b", "c"],
    rest: "d",
  });
});

test("takeProgressLines buffers a partial line across chunks", () => {
  const first = takeProgressLines("", "copying pa");
  assert.deepEqual(first, { lines: [], rest: "copying pa" });
  assert.deepEqual(takeProgressLines(first.rest, "th '/nix/store/x'\r"), {
    lines: ["copying path '/nix/store/x'"],
    rest: "",
  });
});

test("takeProgressLines ignores empty and whitespace-only lines", () => {
  assert.deepEqual(takeProgressLines("", "\n \r\n\t\r"), { lines: [], rest: "" });
  assert.deepEqual(takeProgressLines("", "foo\n\n  \nbar\n"), { lines: ["foo", "bar"], rest: "" });
});

test("progressPhase classifies download, build, and preparation lines", () => {
  assert.equal(
    progressPhase("copying path '/nix/store/x' from 'https://cache.nixos.org'"),
    "downloading",
  );
  assert.equal(progressPhase("fetching path '/nix/store/y'"), "downloading");
  assert.equal(progressPhase("downloading 'https://cache.nixos.org'"), "downloading");
  assert.equal(progressPhase("building '/nix/store/abc.drv'"), "building");
  assert.equal(progressPhase("built '/nix/store/abc.drv'"), "building");
  assert.equal(progressPhase("evaluating file 'flake.nix'"), "preparing");
  assert.equal(progressPhase(""), "preparing");
});
