import { COMMANDS } from "../commands";
import { Mission, MissionManager } from "../missions/missionManager";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { runLine } from "../shell/interpreter";
import { SessionState } from "../shell/session";

const BANNER = [
  "Loki's Gambit v0.1",
  "type `help` for a list of commands, `missions` to see your objectives.",
  "",
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class Terminal {
  private readonly screenEl: HTMLElement;
  private readonly inputEl: HTMLInputElement;
  private readonly promptEl: HTMLElement;

  private readonly session: SessionState;
  private readonly missions: MissionManager;
  private readonly ctx: CommandContext;

  private readonly history: string[] = [];
  private historyIndex = 0;

  private pendingResolve: ((value: string) => void) | null = null;

  constructor(
    screenEl: HTMLElement,
    inputEl: HTMLInputElement,
    promptEl: HTMLElement,
    session: SessionState,
    missions: MissionManager,
  ) {
    this.screenEl = screenEl;
    this.inputEl = inputEl;
    this.promptEl = promptEl;
    this.session = session;
    this.missions = missions;

    this.ctx = {
      session: this.session,
      missions: this.missions,
      print: (line = "") => this.print(line),
      clear: () => this.clearScreen(),
      requestLine: (promptText: string, opts?: RequestLineOptions) => this.readLine(promptText, !!opts?.mask),
    };

    this.inputEl.addEventListener("keydown", (e) => this.onKeyDown(e));
  }

  print(line = ""): void {
    const row = document.createElement("div");
    row.className = "line";
    row.textContent = line;
    this.screenEl.appendChild(row);
    this.screenEl.scrollTop = this.screenEl.scrollHeight;
  }

  clearScreen(): void {
    this.screenEl.replaceChildren();
  }

  focus(): void {
    this.inputEl.focus({ preventScroll: true });
  }

  insertText(text: string): void {
    this.inputEl.value = text;
    this.focus();
  }

  simulateTab(): void {
    this.completeTab();
  }

  interrupt(): void {
    this.print(`${this.promptEl.textContent}${this.inputEl.value}`);
    this.print("^C");
    this.inputEl.value = "";
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      resolve("");
    }
  }

  private readLine(label: string, masked: boolean): Promise<string> {
    this.promptEl.textContent = label;
    this.inputEl.type = masked ? "password" : "text";
    this.inputEl.value = "";
    this.inputEl.disabled = false;
    this.focus();
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  private submitCurrentInput(): void {
    const value = this.inputEl.value;
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      const label = this.promptEl.textContent ?? "";
      this.print(this.inputEl.type === "password" ? label : `${label}${value}`);
      this.inputEl.value = "";
      this.inputEl.type = "text";
      this.inputEl.disabled = true;
      resolve(value);
      return;
    }

    this.print(`${this.promptEl.textContent}${value}`);
    this.inputEl.value = "";
    if (value.trim().length > 0) {
      this.history.push(value);
      this.historyIndex = this.history.length;
    }
    void this.dispatch(value);
  }

  private async dispatch(value: string): Promise<void> {
    this.inputEl.disabled = true;
    try {
      await runLine(value, this.ctx);
    } finally {
      this.inputEl.disabled = false;
      this.updatePromptLabel();
      this.focus();
    }
  }

  private updatePromptLabel(): void {
    this.promptEl.textContent = this.session.prompt;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key.toLowerCase() === "c") {
      e.preventDefault();
      this.interrupt();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      this.submitCurrentInput();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      this.completeTab();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      this.navigateHistory(-1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      this.navigateHistory(1);
      return;
    }
  }

  private navigateHistory(direction: number): void {
    if (this.history.length === 0) return;
    this.historyIndex = Math.min(Math.max(this.historyIndex + direction, 0), this.history.length);
    this.inputEl.value = this.history[this.historyIndex] ?? "";
  }

  private completeTab(): void {
    const value = this.inputEl.value;
    const hasSpace = value.includes(" ");
    if (!hasSpace) {
      const matches = [...COMMANDS.keys()].filter((name) => name.startsWith(value)).sort();
      this.applyCompletion(value, matches);
      return;
    }
    const parts = value.split(" ");
    const last = parts[parts.length - 1];
    const listing = this.session.vfs.list(".");
    const names = listing.ok ? listing.entries.map((n) => n.name) : [];
    const matches = names.filter((name) => name.startsWith(last)).sort();
    if (matches.length === 1) {
      parts[parts.length - 1] = matches[0];
      this.inputEl.value = parts.join(" ");
    } else if (matches.length > 1) {
      this.print(`${this.promptEl.textContent}${value}`);
      this.print(matches.join("  "));
    }
  }

  private applyCompletion(current: string, matches: string[]): void {
    if (matches.length === 1) {
      this.inputEl.value = `${matches[0]} `;
    } else if (matches.length > 1) {
      this.print(`${this.promptEl.textContent}${current}`);
      this.print(matches.join("  "));
    }
  }

  start(): void {
    for (const line of BANNER) this.print(line);
    this.updatePromptLabel();
    this.focus();
  }

  async deliverMissionBriefing(mission: Mission): Promise<void> {
    this.print("");
    this.print(`>>> incoming transmission: ${mission.mail.subject}`);
    await sleep(200);
    for (const line of mission.briefing) {
      await sleep(180);
      this.print(line);
    }
    this.print("");
    this.updatePromptLabel();
    this.focus();
  }
}
