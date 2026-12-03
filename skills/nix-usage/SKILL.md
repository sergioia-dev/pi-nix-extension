---
name: nix-usage
description: "Use when choosing or troubleshooting Nix commands in Pi: nix develop, nix shell, nix-shell, nix run, nix build, flakes, devshells, or package environments. Covers /nix commands and when a command must run inside the active environment."
---

# Nix usage in Pi

## Pick the command

| Need | Raw Nix | In Pi | Stays active |
| --- | --- | --- | --- |
| Enter a flake devShell | `nix develop .#name` | `/nix develop .#name` | Yes |
| Enter a legacy `shell.nix` project | `nix-shell` | `/nix shell` | Yes |
| Get one legacy package | `nix-shell -p pkg` | `/nix shell -p pkg` | Yes |
| Get a package from a flake | `nix shell nixpkgs#pkg` | `/nix shell nixpkgs#pkg` | Yes |
| Run an app once | `nix run ...` | `/nix run ...` | No |
| Build an output | `nix build ...` | `/nix build ...` | No |
| Run another Nix command | `nix <subcommand>` | `/nix <subcommand>` | No |

Use `nix develop` for flake devShells, `nix-shell` for legacy `shell.nix` projects, and `nix shell` for temporary package environments.

## Modern `nix shell` vs legacy `nix-shell`

- Modern `nix shell` takes installables such as `nixpkgs#hello`, `.#app`, or a store path. It does not use `-p`.
- Legacy `nix-shell` takes `-p`, `shell.nix`, `--run`, `-A`, and `-I`.
- `/nix shell` dispatches on `#`: any argument containing `#` uses modern `nix shell`; otherwise it uses legacy `nix-shell`.
- `nix develop` is the flake devShell command. It is not an alias for `nix-shell`.

## Activation in Pi

- `/nix develop` and `/nix shell` capture the environment exported by Nix.
- The environment applies to Pi's `bash` tool and user `!` commands. `read`, `grep`, `find`, and `ls` keep Pi's host environment.
- Pi is not restarted and `process.env` is not modified.
- `/nix off` deactivates. `/reload`, a session switch, or exit also clears it.
- `-c`, `--command`, and legacy `--run` are reserved. Use `/nix develop .#x -- <command>` instead.
- Capturing times out after 15 minutes. The first run may download packages and shows the live `❄` indicator.
- A failed activation leaves the previous environment active.

## Recipes

### Enter a project devShell

```text
/nix develop .#backend
cargo test
```

Or run one command after activation:

```text
/nix develop .#backend -- cargo test
```

### Use a temporary package environment

```text
/nix shell nixpkgs#cargo
cargo --version
```

Legacy package form:

```text
/nix shell -p cargo
```

Legacy project form:

```text
cd project
/nix shell
```

### Run an app without activating

```text
/nix run nixpkgs#hello
/nix run .#app -- --help
```

### Build

```text
/nix build .#hello
/nix build --dry-run .#hello
/nix build --out-link result .#hello
/nix build --background .#hello
```

See the package README for the full `/nix build` flag list.

### Other Nix commands

```text
/nix flake show
/nix eval .#packages.x86_64-linux.default
```

## Pitfalls

- `nix shell -p pkg` is invalid. Use `nix-shell -p pkg` or `/nix shell -p pkg`.
- `nix-shell nixpkgs#pkg` is invalid. Use `nix shell nixpkgs#pkg` or `/nix shell nixpkgs#pkg`.
- `nix run` does not leave a reusable environment. Use `/nix shell` or `/nix develop` for that.
- `/nix run` and other `/nix <subcommand>` calls use Pi's host environment, not the active devShell. Run them from the `bash` tool if they need the active environment.
- `/nix build` is handled by the bundled build engine. Do not install `pi-nix-build` alongside this package; it would register the same tools twice.
