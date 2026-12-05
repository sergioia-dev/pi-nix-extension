import assert from "node:assert/strict";
import test from "node:test";

import type { Theme } from "@earendil-works/pi-coding-agent";

import type { BuildDetails } from "../vendor/pi-nix-build/details.ts";
import { renderBuild } from "../vendor/pi-nix-build/render.ts";

// Only `status` is read while a build runs; finished rendering is covered by pi-nix-build.
const running = { status: "running" } as BuildDetails;
const theme = {} as Theme;

test("a running build leaves the tool row to the widget", () => {
  const component = renderBuild(running, { expanded: false, now: 0 }, theme);
  assert.deepEqual(component.render(80), []);
});
