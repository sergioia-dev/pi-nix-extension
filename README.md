# pi-nix

A [Pi](https://pi.dev) extension that adds a `/nix` command for entering Nix development shells and running Nix commands.

## Install

From this directory:

```sh
pi install ./
```

Or load it for one session:

```sh
pi -e .
```

After npm publishing:

```sh
pi install npm:pi-nix
```

## Usage

```text
/nix develop <args> [-- <command>]
/nix shell <args> [-- <command>]
/nix <subcommand> <args>
/nix off
```

### Enter a devshell

```text
/nix develop
/nix develop .#backend
/nix develop .#backend -- cargo test
```

`/nix develop` defaults to `.`. The environment is captured from `nix develop <args> --command bash -c ...` and applied to the agent's `bash` tool and user `!` commands.

### Enter a legacy nix-shell

```text
/nix shell
/nix shell -p hello
/nix shell -p hello -- hello
```

`/nix shell` maps to **legacy `nix-shell`**, not the modern flake `nix shell`, so `-p package` works as expected.

### Run a one-off Nix command

```text
/nix build .#package
/nix run .#app -- --flag
/nix flake show
```

Any subcommand other than `develop`, `shell`, and `off` is passed to `nix` as a one-off command:

```text
nix <subcommand> <args>
```

One-off commands run with Pi's host environment. They do **not** activate, deactivate, or modify the current shell. Use the agent's `bash` tool or `!` if you want a one-off command inside the active devshell.

### Deactivate

```text
/nix off
```

`/nix develop off` is treated as a `nix develop` argument named `off`, not as deactivation.

## Behavior

- The active environment applies to the built-in `bash` tool and user `!` commands only. `read`, `grep`, `find`, and `ls` keep Pi's host environment.
- Pi is not restarted and `process.env` is not modified. A manual `/reload`, session switch, or exit clears the active shell; run `/nix develop` or `/nix shell` again.
- The extension captures exported environment values, including exported bash functions (`BASH_FUNC_*`). Shell aliases and unexported shell variables are not captured.
- Activation arguments are passed literally; no variable or `~` expansion is performed.
- `-c`, `--command`, and (for `nix-shell`) `--run` are reserved because the extension uses them to capture the environment. Use the `-- <command>` form instead.
- Capturing the environment times out after 5 minutes. Tail commands and one-off commands use a 30-minute timeout when the UI cannot show a terminal.
- A failed activation leaves the previously active environment untouched.

## Development

```sh
npm install
npm run check
npm pack --dry-run
pi -e .
```

`npm run check` runs TypeScript type checking and the unit tests.

## License

MIT
