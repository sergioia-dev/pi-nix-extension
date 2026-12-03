import type { ExtensionUIContext, Theme } from "@earendil-works/pi-coding-agent";
import { type TUI, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

import { progressPhase, stripAnsi } from "../lib/progress.ts";

const WIDGET_KEY = "pi-nix-shell";
const SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
const TICK_MS = 100;
const MAX_DETAIL_CHARS = 200;

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  return minutes > 0 ? `${minutes}m ${String(total % 60).padStart(2, "0")}s` : `${total}s`;
}

/** Live progress above the editor while Pi captures a nix develop/nix-shell environment. */
export class ShellProgress {
  private readonly startedAt = Date.now();
  private readonly ui: ExtensionUIContext;
  private readonly label: string;
  private readonly args: string;
  private readonly enabled: boolean;
  private line = "";
  private tui: TUI | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(ui: ExtensionUIContext, label: string, args: string, enabled: boolean) {
    this.ui = ui;
    this.label = label;
    this.args = args;
    this.enabled = enabled;
  }

  start(): void {
    if (!this.enabled || this.timer) return;
    this.ui.setWidget(WIDGET_KEY, (tui, theme) => {
      this.tui = tui;
      return { render: (width) => this.render(width, theme), invalidate: () => {} };
    });
    this.timer = setInterval(() => this.tui?.requestRender(), TICK_MS);
  }

  detail = (line: string): void => {
    const sanitized = stripAnsi(line).replace(/\s+/g, " ").trim().slice(0, MAX_DETAIL_CHARS);
    if (sanitized === this.line) return;
    this.line = sanitized;
    this.tui?.requestRender();
  };

  stop(): void {
    if (!this.enabled) return;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.ui.setWidget(WIDGET_KEY, undefined);
    this.tui = undefined;
  }

  private render(width: number, theme: Theme): string[] {
    const now = Date.now();
    const frame = SPINNER[Math.floor(now / TICK_MS) % SPINNER.length];
    const phase = progressPhase(this.line);
    const elapsed = formatElapsed(now - this.startedAt);
    const lead = `❄ ${this.label} `;
    const suffixText = `  ${frame} ${phase}  ${elapsed}`;
    const argsWidth = Math.max(1, width - visibleWidth(lead) - visibleWidth(suffixText));
    const header =
      `${theme.fg("accent", "❄")} ${theme.fg("text", theme.bold(this.label))} ` +
      `${theme.fg("muted", truncateToWidth(this.args, argsWidth))}  ` +
      `${theme.fg("accent", frame)} ${theme.fg("muted", phase)}  ` +
      `${theme.fg("dim", elapsed)}`;
    return [
      truncateToWidth(header, width),
      truncateToWidth(`  ${theme.fg("dim", this.line || "waiting for Nix…")}`, width),
    ];
  }
}
