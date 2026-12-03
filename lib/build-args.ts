export interface BuildArgs {
  installables: string[];
  attrs: string[];
  extraArgs: string[];
  file?: string;
  expr?: string;
  outLink?: string;
  dryRun?: boolean;
  background?: boolean;
}

const VALUE_FLAGS: Record<string, "file" | "expr" | "attr" | "outLink"> = {
  "-f": "file",
  "--file": "file",
  "-E": "expr",
  "--expr": "expr",
  "-A": "attr",
  "--attr": "attr",
  "-o": "outLink",
  "--out-link": "outLink",
};

export function parseBuildArgs(tokens: string[]): BuildArgs {
  const parsed: BuildArgs = { installables: [], attrs: [], extraArgs: [] };

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];

    if (token === "--") {
      parsed.extraArgs.push(...tokens.slice(index + 1));
      break;
    }
    if (token === "--dry-run") {
      parsed.dryRun = true;
      continue;
    }
    if (token === "--background") {
      parsed.background = true;
      continue;
    }

    const [flag, inline] = splitInlineValue(token);
    const target = VALUE_FLAGS[flag];
    if (target) {
      const value = inline ?? tokens[++index];
      if (value === undefined) {
        throw new Error(`Missing value for ${flag}`);
      }
      if (target === "attr") parsed.attrs.push(value);
      else parsed[target] = value;
      continue;
    }
    if (token.startsWith("-")) {
      throw new Error(`Unknown flag ${token}; pass Nix flags after --.`);
    }
    parsed.installables.push(token);
  }

  if ((parsed.file || parsed.expr) && parsed.installables.length > 0) {
    throw new Error("Pass either installables (flakes) or file/expr (nix-build), not both.");
  }
  if (parsed.attrs.length > 0 && !parsed.file && !parsed.expr) {
    throw new Error("Attributes (-A/--attr) require a file (-f/--file) or expression (-E/--expr).");
  }
  if (parsed.installables.length === 0 && !parsed.file && !parsed.expr) {
    parsed.installables.push(".");
  }

  return parsed;
}

/** Splits `--flag=value` and `-o=value`; a bare flag keeps its value in the next token. */
function splitInlineValue(token: string): [string, string | undefined] {
  const equals = token.indexOf("=");
  if (equals <= 0) return [token, undefined];
  return [token.slice(0, equals), token.slice(equals + 1)];
}
