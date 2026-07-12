import { createInitialFileSystem } from "./fs/world";
import { MissionManager } from "./missions/missionManager";
import { SessionState } from "./shell/session";
import { MatrixRain } from "./ui/matrixRain";
import { renderShortcutBar } from "./ui/shortcutBar";
import { Terminal } from "./ui/terminal";
import "./style.css";

function setViewportHeightVar(): void {
  const height = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

function buildLayout(root: HTMLElement): {
  screen: HTMLElement;
  prompt: HTMLElement;
  input: HTMLInputElement;
  shortcuts: HTMLElement;
} {
  root.innerHTML = `
    <div id="screen" class="screen"></div>
    <div id="shortcuts" class="shortcut-bar"></div>
    <div class="input-row">
      <span id="prompt" class="prompt"></span>
      <input id="cmd-input" class="cmd-input" type="text" autocomplete="off" autocapitalize="off"
        autocorrect="off" spellcheck="false" inputmode="text" />
    </div>
  `;
  return {
    screen: root.querySelector("#screen") as HTMLElement,
    prompt: root.querySelector("#prompt") as HTMLElement,
    input: root.querySelector("#cmd-input") as HTMLInputElement,
    shortcuts: root.querySelector("#shortcuts") as HTMLElement,
  };
}

function startMatrixRain(): void {
  const canvas = document.getElementById("matrix-bg");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const rain = new MatrixRain(canvas);
  rain.start();
}

function main(): void {
  const root = document.getElementById("app");
  if (!root) return;

  startMatrixRain();

  const { screen, prompt, input, shortcuts } = buildLayout(root);

  const session = new SessionState(createInitialFileSystem());
  const missions = new MissionManager();
  const terminal = new Terminal(screen, input, prompt, session, missions);

  renderShortcutBar(shortcuts, terminal);

  root.addEventListener("click", () => terminal.focus());

  setViewportHeightVar();
  window.addEventListener("resize", setViewportHeightVar);
  window.visualViewport?.addEventListener("resize", setViewportHeightVar);

  terminal.start();
}

main();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      /* PWA is optional; ignore registration failures (e.g. during local dev) */
    });
  });
}
