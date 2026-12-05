# pi-nix-build

Vendored from https://github.com/Moraxyc/pi-nix-build at version 0.2.2.

Licensed under the MIT license; see `LICENSE`.

Local modifications:

- `index.ts` exports `NixBuildRuntime` and returns the widget, job manager,
  session `.drv` tracker, and session runs so `/nix build` can share them with
  the registered `nix_build` tool.
- `render.ts`: `renderBuild` draws nothing while a build runs, so live progress
  appears only in the widget above the editor, not twice.
