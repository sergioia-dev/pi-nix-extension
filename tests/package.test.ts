import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const packageJson = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
const skill = await readFile(new URL("skills/nix-usage/SKILL.md", root), "utf8");

test("package declares the bundled skill", () => {
  assert.deepEqual(packageJson.pi.skills, ["./skills"]);
  assert.ok(packageJson.files.includes("skills/"));
});

test("skill has valid frontmatter", () => {
  assert.match(skill, /^---\nname: nix-usage\n/m);
  assert.match(skill, /^description: ".*"$/m);
});

test("skill covers the supported Nix commands", () => {
  for (const command of ["nix develop", "nix shell", "nix-shell", "nix run", "nix build"]) {
    assert.ok(skill.includes(command), `missing ${command}`);
  }
});
