import { Terminal } from "./terminal";

interface ShortcutDef {
  label: string;
  action: (terminal: Terminal) => void;
}

const SHORTCUTS: ShortcutDef[] = [
  { label: "Tab", action: (t) => t.simulateTab() },
  { label: "Ctrl+C", action: (t) => t.interrupt() },
  { label: "ls", action: (t) => t.insertText("ls ") },
  { label: "cd", action: (t) => t.insertText("cd ") },
  { label: "cat", action: (t) => t.insertText("cat ") },
  { label: "grep", action: (t) => t.insertText("grep ") },
  { label: "nmap", action: (t) => t.insertText("nmap ") },
  { label: "ssh", action: (t) => t.insertText("ssh ") },
  { label: "sudo -l", action: (t) => t.insertText("sudo -l") },
  { label: "submit", action: (t) => t.insertText("submit ") },
  { label: "clear", action: (t) => t.insertText("clear") },
];

export function renderShortcutBar(container: HTMLElement, terminal: Terminal): void {
  for (const shortcut of SHORTCUTS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "shortcut-btn";
    button.textContent = shortcut.label;
    button.addEventListener("click", () => shortcut.action(terminal));
    container.appendChild(button);
  }
}
