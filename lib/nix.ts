export interface ParsedCommand {
  subcommand: string;
  rest: string;
}

export interface ParsedArgs {
  args: string[];
  tail: string;
}

interface Word {
  value: string;
  start: number;
  end: number;
  raw: string;
}

function isSpace(char: string): boolean {
  return char === " " || char === "\t" || char === "\n" || char === "\r";
}

function scanWordAt(input: string, start: number): { word: Word; next: number } {
  const tokenStart = start;
  let index = start;
  let value = "";
  let quote: "'" | '"' | undefined;

  while (index < input.length) {
    const char = input[index];

    if (quote !== undefined) {
      if (char === quote) {
        quote = undefined;
        index += 1;
        continue;
      }
      if (char === "\\" && quote === '"') {
        if (index + 1 >= input.length) {
          throw new Error("Unterminated escape in quoted argument");
        }
        value += input[index + 1];
        index += 2;
        continue;
      }
      value += char;
      index += 1;
      continue;
    }

    if (char === "'" || char === '"') {
      quote = char;
      index += 1;
      continue;
    }
    if (char === "\\") {
      if (index + 1 >= input.length) {
        throw new Error("Unterminated escape in argument");
      }
      value += input[index + 1];
      index += 2;
      continue;
    }
    if (isSpace(char)) {
      break;
    }

    value += char;
    index += 1;
  }

  if (quote !== undefined) {
    throw new Error("Unterminated quote in argument");
  }

  return {
    word: { value, start: tokenStart, end: index, raw: input.slice(tokenStart, index) },
    next: index,
  };
}

function scanWords(input: string): Word[] {
  const words: Word[] = [];
  let index = 0;

  while (index < input.length) {
    while (index < input.length && isSpace(input[index])) {
      index += 1;
    }
    if (index >= input.length) {
      break;
    }

    const { word, next } = scanWordAt(input, index);
    words.push(word);
    index = next;
  }

  return words;
}

export function splitCommand(input: string): ParsedCommand {
  let index = 0;
  while (index < input.length && isSpace(input[index])) {
    index += 1;
  }
  if (index >= input.length) {
    return { subcommand: "", rest: "" };
  }

  const { word, next } = scanWordAt(input, index);
  return { subcommand: word.value, rest: input.slice(next).trimStart() };
}

export function tokenizeArgs(input: string): string[] {
  return scanWords(input).map((word) => word.value);
}

export function parseNixArgs(input: string): ParsedArgs {
  const words = scanWords(input);
  const separator = words.findIndex((word) => word.raw === "--");

  if (separator === -1) {
    return { args: words.map((word) => word.value), tail: "" };
  }

  return {
    args: words.slice(0, separator).map((word) => word.value),
    tail: input.slice(words[separator].end).trimStart(),
  };
}

export function parseNulEnv(raw: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};

  for (const entry of raw.split("\0")) {
    if (entry === "") {
      continue;
    }
    const equals = entry.indexOf("=");
    if (equals <= 0) {
      continue;
    }
    env[entry.slice(0, equals)] = entry.slice(equals + 1);
  }

  return env;
}

export function mergeNixEnv(base: NodeJS.ProcessEnv, nix: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const merged: NodeJS.ProcessEnv = { ...base };

  for (const [key, value] of Object.entries(nix)) {
    if (value === undefined || key.startsWith("PI_")) {
      continue;
    }
    merged[key] = value;
  }

  return merged;
}

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
