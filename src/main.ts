import { createInitialFileSystem } from "./fs/world";
import { MissionManager } from "./missions/missionManager";
import { SessionState } from "./shell/session";
import { MailView } from "./ui/mailView";
import { MatrixRain } from "./ui/matrixRain";
import { renderShortcutBar } from "./ui/shortcutBar";
import { Terminal } from "./ui/terminal";
import "./style.css";

type ViewName = "mail" | "terminal";

function setViewportHeightVar(): void {
  const height = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

function buildLayout(root: HTMLElement): {
  mailView: HTMLElement;
  terminalOverlay: HTMLElement;
  screen: HTMLElement;
  prompt: HTMLElement;
  input: HTMLInputElement;
  shortcuts: HTMLElement;
  tabMail: HTMLButtonElement;
  tabTerminal: HTMLButtonElement;
} {
  root.innerHTML = `
    <header class="app-header">
      <span class="app-title">LOKI'S GAMBIT</span>
      <nav class="tab-bar">
        <button type="button" class="tab-btn" data-tab="mail">MAIL</button>
        <button type="button" class="tab-btn" data-tab="terminal">TERMINAL</button>
      </nav>
    </header>
    <div class="app-body">
      <div id="mail-view" class="view mail-view"></div>
      <div id="terminal-overlay" class="terminal-overlay hidden">
        <div class="terminal-window">
          <div class="terminal-titlebar">
            <span class="terminal-dots">
              <span class="terminal-dot terminal-dot--red"></span>
              <span class="terminal-dot terminal-dot--yellow"></span>
              <span class="terminal-dot terminal-dot--green"></span>
            </span>
            <span class="terminal-titlebar__title">loki@gambit:~</span>
          </div>
          <div class="terminal-body">
            <div id="screen" class="screen"></div>
            <div id="shortcuts" class="shortcut-bar"></div>
            <div class="input-row">
              <span id="prompt" class="prompt"></span>
              <input id="cmd-input" class="cmd-input" type="text" autocomplete="off" autocapitalize="off"
                autocorrect="off" spellcheck="false" inputmode="text" />
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  return {
    mailView: root.querySelector("#mail-view") as HTMLElement,
    terminalOverlay: root.querySelector("#terminal-overlay") as HTMLElement,
    screen: root.querySelector("#screen") as HTMLElement,
    prompt: root.querySelector("#prompt") as HTMLElement,
    input: root.querySelector("#cmd-input") as HTMLInputElement,
    shortcuts: root.querySelector("#shortcuts") as HTMLElement,
    tabMail: root.querySelector('[data-tab="mail"]') as HTMLButtonElement,
    tabTerminal: root.querySelector('[data-tab="terminal"]') as HTMLButtonElement,
  };
}

function setupTitleScreen(onStart: () => void): void {
  const titleView = document.getElementById("title-view");
  const canvas = document.getElementById("matrix-bg");
  const startButton = document.getElementById("start-button");
  if (!titleView || !(canvas instanceof HTMLCanvasElement) || !startButton) return;

  const rain = new MatrixRain(canvas);
  rain.start();

  startButton.addEventListener(
    "click",
    () => {
      rain.stop();
      rain.clear();
      titleView.classList.add("hidden");
      onStart();
    },
    { once: true },
  );
}

function main(): void {
  const root = document.getElementById("app");
  if (!root) return;

  const { mailView, terminalOverlay, screen, prompt, input, shortcuts, tabMail, tabTerminal } = buildLayout(root);

  const session = new SessionState(createInitialFileSystem());
  const missions = new MissionManager();
  const terminal = new Terminal(screen, input, prompt, session, missions);

  renderShortcutBar(shortcuts, terminal);

  terminalOverlay.addEventListener("click", () => terminal.focus());

  function showView(view: ViewName): void {
    // メール画面は常時マウントしたまま（PCのデスクトップのように背景表示を維持する）。
    terminalOverlay.classList.toggle("hidden", view !== "terminal");
    tabMail.classList.toggle("active", view === "mail");
    tabTerminal.classList.toggle("active", view === "terminal");
    mail.render();
    if (view === "terminal") {
      terminal.focus();
    }
  }

  const mail = new MailView(mailView, missions, (missionId) => {
    const mission = missions.missions.find((m) => m.id === missionId);
    if (!mission) return;
    const alreadyAccepted = mission.accepted;
    missions.accept(missionId);
    showView("terminal");
    if (!alreadyAccepted) {
      void terminal.deliverMissionBriefing(mission);
    }
  });

  tabMail.addEventListener("click", () => showView("mail"));
  tabTerminal.addEventListener("click", () => showView("terminal"));

  setViewportHeightVar();
  window.addEventListener("resize", setViewportHeightVar);
  window.visualViewport?.addEventListener("resize", setViewportHeightVar);

  terminal.start();
  showView("mail");

  setupTitleScreen(() => {
    root.classList.remove("hidden");
  });
}

main();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      /* PWA is optional; ignore registration failures (e.g. during local dev) */
    });
  });
}
