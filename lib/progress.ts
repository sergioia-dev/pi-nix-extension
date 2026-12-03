const ANSI_ESCAPE =
  /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b\n]*(?:\x07|\x1b\\)|[@-_])/g;
/** Control characters except tab, newline, and carriage return. */
const CONTROL_CHARACTER = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

export type ProgressPhase = "downloading" | "building" | "preparing";

export interface ProgressLines {
  /** Completed lines, without blank ones. */
  lines: string[];
  /** Text after the last separator, still waiting for its line ending. */
  rest: string;
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE, "").replace(CONTROL_CHARACTER, "");
}

export function takeProgressLines(buffer: string, chunk: string): ProgressLines {
  const parts = (buffer + chunk).split(/\r\n|\r|\n/);
  const rest = parts.pop() ?? "";
  return { lines: parts.filter((line) => line.trim() !== ""), rest };
}

export function progressPhase(line: string): ProgressPhase {
  const lower = line.toLowerCase();
  if (lower.includes("copying path") || lower.includes("fetch") || lower.includes("download")) {
    return "downloading";
  }
  if (lower.includes("building") || lower.includes("built")) {
    return "building";
  }
  return "preparing";
}
