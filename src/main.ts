import { BgmEngine } from "./audio/bgm";
import { COMMANDS } from "./commands";
import {
  createAegisFinalScenario,
  createBoss2Scenario,
  createBoss2StoryScenario,
  createBoss3Scenario,
  createBoss3StoryScenario,
  createDefenseTutorialScenario,
  createShockBossScenario,
  DefenseScenario,
} from "./defense/engine";
import { controlSessionLog, CONTROL_LOG_PATH, createInitialFileSystem } from "./fs/world";
import { BankManager } from "./missions/bankManager";
import { INCIDENT_DRAFT, INCIDENT_DRAFT_PATH } from "./missions/chapter1";
import { ChatManager, JACK_OPENING } from "./missions/chatManager";
import { applyJackAfterWorkChoice, maybeTriggerJackAfterWork } from "./missions/jackAfterWork";
import { MissionFinalizeContext, MissionManager } from "./missions/missionManager";
import { NewsManager } from "./missions/newsManager";
import { TrainingManager } from "./missions/trainingManager";
import { SessionState } from "./shell/session";
import {
  decayDetectionGauge,
  GameState,
  recordDiscoveredAnswers,
  recordDiscoveredCredentials,
  recordDiscoveredIps,
  resolveEnding,
} from "./state/gameState";
import { advanceGarethArrest, lockRoute, recordGarethSkip } from "./state/routeDecision";
import { SaveManager } from "./state/saveManager";
import { sleep } from "./util/sleep";
import { BankView } from "./ui/bankView";
import { ChatView } from "./ui/chatView";
import { DefenseConsole } from "./ui/defenseConsole";
import { DesktopView } from "./ui/desktopView";
import { HelpView } from "./ui/helpView";
import { MailView } from "./ui/mailView";
import { InsightNotificationView } from "./ui/insightNotification";
import { MailToastView } from "./ui/mailToast";
import { MatrixRain } from "./ui/matrixRain";
import { NewsView } from "./ui/newsView";
import { renderShortcutBar } from "./ui/shortcutBar";
import { Terminal } from "./ui/terminal";
import { isNarrowViewport, onNarrowViewportChange } from "./ui/viewport";
import { ThoughtWindow } from "./ui/thoughtWindow";
import { StaticNoiseOverlay } from "./ui/staticNoise";
import { MissionClearOverlay, missionClearLabelFor } from "./ui/missionClearOverlay";
import { Ending, EndingOverlay, ENDING_SCRIPTS } from "./ui/endingOverlay";
import { MissionNav } from "./ui/missionNav";
import { TrainingConsole } from "./ui/trainingConsole";
import { TrainingView } from "./ui/trainingView";
import "./style.css";
import "./ui/workstation.css";
import "./ui/mobile.css";

type ViewName = "mail" | "chat" | "bank" | "news" | "training" | "training-console" | "terminal" | "defense";

function setViewportMetrics(): void {
  const vv = window.visualViewport;
  const height = vv?.height ?? window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${height}px`);
  // 入力欄フォーカス時、モバイルブラウザ(特にiOS Safari)は「フォーカス位置が見えるように」
  // visualViewport自体を下へパン(スクロール)することがある。position:fixedの要素はレイアウト
  // ビューポート基準のままなので、そのパン量(vv.offsetTop)だけ画面上端の外へ押し出されて見えなく
  // なってしまう。#appをそのパン量ぶん下へtranslateして常にvisualViewportに追従させ、
  // 高さも常にvv.heightに合わせているため、#appの矩形は常に「実際に見えている領域」と一致する。
  // (transformを持つ要素はposition:fixedな子孫の基準にもなるため、以後#appの内部にある
  // 「キーボード直上に固定表示する」入力欄も、この#appの矩形を基準にbottom:0で配置できる。)
  const offsetTop = vv?.offsetTop ?? 0;
  document.documentElement.style.setProperty("--viewport-offset-top", `${offsetTop}px`);
  // キーボードが実際に開いている(可視領域がウィンドウ全体より明確に小さい)時だけ、
  // 入力欄の固定表示を有効にする。これがないと、キーボードが閉じている間も固定位置が
  // 他のUI(モード切替ボタン等)に重なってしまう。
  const keyboardOpen = vv ? window.innerHeight - vv.height - offsetTop > 0 : false;
  document.documentElement.classList.toggle("keyboard-open", keyboardOpen);
}

/** final-showdown(動的分岐のため特別扱い)以外の防御ミッションの、mission.id→シナリオの対応表
 *  (2026-07-28新設)。未登録のidはdefense-drill-1が使ってきた既定(createBoss1Scenario、
 *  DefenseConsole.start既定値)のまま。
 *
 *  Phase 5 Step 2+3(章立て再構成): ストーリー防御戦を v2(`docs/03`)Ch5 の2枠へ整理。
 *  旧 submit フラグ経由(triggersShock/Boss2/Boss3)をやめ、仮ミッション(kind: "defense")へ:
 *   - K04 THE GAMBIT     = ショックボス(`createShockBossScenario`)。クリア後にショック演出。
 *   - M08 INCIDENT RESPONSE = ボス2ストーリー版を re-home。
 *   - M12 DEFENSE           = ボス3ストーリー版を re-home。
 *  訓練ドリル(defense-drill-2/3)は従来どおり非ストーリー版のまま。 */
const DEFENSE_SCENARIOS_BY_MISSION_ID: Record<string, () => DefenseScenario> = {
  "defense-tutorial": createDefenseTutorialScenario,
  "defense-drill-2": createBoss2Scenario,
  "defense-drill-3": createBoss3Scenario,
  "m08-incident-response": createBoss2StoryScenario,
  "m12-defense": createBoss3StoryScenario,
  "k04-the-gambit": createShockBossScenario,
};

const MOBILE_ACTIONS_HTML = `
  <div class="input-row__mobile-actions">
    <button type="button" class="cb-btn cb-btn--execute cb-btn--compact mobile-exec-btn">実行</button>
    <button type="button" class="cb-btn cb-btn--clear cb-btn--compact mobile-clear-btn">削除</button>
  </div>
`;

interface AppLayout {
  appMenuBtn: HTMLButtonElement;
  appMenu: HTMLElement;
  appCloseBtn: HTMLButtonElement;
  mailView: HTMLElement;
  chatView: HTMLElement;
  bankView: HTMLElement;
  newsView: HTMLElement;
  trainingView: HTMLElement;
  trainingOverlay: HTMLElement;
  trainingCloseBtn: HTMLButtonElement;
  trainingWindowStack: HTMLElement;
  trainingScreen: HTMLElement;
  trainingTitle: HTMLElement;
  trainingPrompt: HTMLElement;
  trainingInput: HTMLTextAreaElement;
  trainingInputRow: HTMLElement;
  trainingMobileExecBtn: HTMLButtonElement;
  trainingMobileClearBtn: HTMLButtonElement;
  trainingModeToggle: HTMLElement;
  trainingCommandBuilder: HTMLElement;
  trainingCommandBuilderExec: HTMLButtonElement;
  trainingCommandBuilderCancel: HTMLButtonElement;
  trainingResult: HTMLElement;
  tabTraining: HTMLButtonElement;
  terminalOverlay: HTMLElement;
  terminalCloseBtn: HTMLButtonElement;
  terminalWindow: HTMLElement;
  terminalTitlebar: HTMLElement;
  terminalMinimizeBtn: HTMLButtonElement;
  terminalMaximizeBtn: HTMLButtonElement;
  windowStack: HTMLElement;
  screen: HTMLElement;
  prompt: HTMLElement;
  input: HTMLTextAreaElement;
  inputRow: HTMLElement;
  mobileExecBtn: HTMLButtonElement;
  mobileClearBtn: HTMLButtonElement;
  shortcuts: HTMLElement;
  modeToggle: HTMLElement;
  commandBuilder: HTMLElement;
  commandBuilderExec: HTMLButtonElement;
  commandBuilderCancel: HTMLButtonElement;
  tabMail: HTMLButtonElement;
  tabChat: HTMLButtonElement;
  tabBank: HTMLButtonElement;
  tabNews: HTMLButtonElement;
  tabTerminal: HTMLButtonElement;
  defenseOverlay: HTMLElement;
  defenseRetireBtn: HTMLButtonElement;
  defenseWindowStack: HTMLElement;
  defenseScreen: HTMLElement;
  defenseStageBar: HTMLElement;
  defenseStageLabel: HTMLElement;
  defenseTimer: HTMLElement;
  defenseModeToggle: HTMLElement;
  defenseCommandBuilder: HTMLElement;
  defenseCommandBuilderExec: HTMLButtonElement;
  defenseCommandBuilderCancel: HTMLButtonElement;
  defenseInputRow: HTMLElement;
  defenseMobileExecBtn: HTMLButtonElement;
  defenseMobileClearBtn: HTMLButtonElement;
  defenseInput: HTMLTextAreaElement;
  defensePrompt: HTMLElement;
  defenseResult: HTMLElement;
  helpOverlay: HTMLElement;
  helpBody: HTMLElement;
  helpCloseBtn: HTMLButtonElement;
  thoughtOverlay: HTMLElement;
  thoughtScreen: HTMLElement;
  staticNoiseCanvas: HTMLCanvasElement;
  missionNavOverlay: HTMLElement;
  missionNavWindow: HTMLElement;
  missionNavTitle: HTMLElement;
  missionNavScreen: HTMLElement;
  missionNavCloseBtn: HTMLButtonElement;
  missionNavCollapseBtn: HTMLButtonElement;
  missionClearOverlay: HTMLElement;
  missionClearLabel: HTMLElement;
  missionClearTitle: HTMLElement;
  missionClearActions: HTMLElement;
  missionClearCloseBtn: HTMLButtonElement;
  missionClearMailBtn: HTMLButtonElement;
  mailToast: HTMLElement;
  mailToastBody: HTMLElement;
  insightToast: HTMLElement;
  insightToastBody: HTMLElement;
  endingOverlay: HTMLElement;
  endingBeats: HTMLElement;
  endingCard: HTMLElement;
  endingCardTitle: HTMLElement;
  endingCardSubtitle: HTMLElement;
}

function buildLayout(root: HTMLElement): AppLayout {
  root.innerHTML = `
    <header class="app-header">
      <div class="app-header__left">
        <button type="button" id="app-menu-btn" class="app-menu-btn" aria-label="メニューを開く" aria-expanded="false">&#9776;</button>
        <nav id="app-menu" class="app-menu hidden">
          <button type="button" class="app-menu__item" data-tab="mail"><svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg> MAIL</button>
          <button type="button" class="app-menu__item" data-tab="chat"><svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H3V6a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h6"/></svg> CHAT</button>
          <button type="button" class="app-menu__item" data-tab="bank"><svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 9-5 9 5H3Zm2 3v7m5-7v7m4-7v7m5-7v7M3 21h18"/></svg> BANK</button>
          <button type="button" class="app-menu__item" data-tab="news"><svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h3v4H8zM14 11h2m-2 4h2M8 18h8"/></svg> NEWS</button>
          <button type="button" class="app-menu__item" data-tab="training"><svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 21 7v5c0 5-9 9-9 9s-9-4-9-9V7l9-4Z"/><path d="m8 12 3 3 5-6"/></svg> TRAINING</button>
          <button type="button" class="app-menu__item" data-tab="terminal"><svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 4 3-4 3m7 0h4"/></svg> TERMINAL</button>
        </nav>
      </div>
      <div id="app-window-title" class="app-window-title">LOKI OS</div>
      <div class="app-header__right">
        <button type="button" class="app-ctrl-btn" aria-label="minimize">&#8722;</button>
        <button type="button" class="app-ctrl-btn" aria-label="maximize">&#9633;</button>
        <button type="button" id="app-close-btn" class="app-ctrl-btn app-ctrl-btn--close" aria-label="close">&#10005;</button>
      </div>
    </header>
    <div class="app-body">
      <div id="mail-view" class="view mail-view"></div>
      <div id="chat-view" class="view chat-view hidden"></div>
      <div id="bank-view" class="view bank-view hidden"></div>
      <div id="news-view" class="view news-view hidden"></div>
      <div id="training-view" class="view training-view hidden"></div>
      <div id="training-overlay" class="terminal-overlay hidden">
        <div id="training-window-stack" class="window-stack">
          <div class="terminal-window">
            <div class="terminal-titlebar">
              <span class="terminal-titlebar__icon">&gt;_</span>
              <span id="training-titlebar-title" class="terminal-titlebar__title">training-range: ~</span>
              <span class="terminal-titlebar__controls">
                <button type="button" class="terminal-ctrl-btn" aria-label="minimize">&#8722;</button>
                <button type="button" class="terminal-ctrl-btn" aria-label="maximize">&#9633;</button>
                <button type="button" id="training-close-btn" class="terminal-ctrl-btn terminal-ctrl-btn--close" aria-label="close">&#10005;</button>
              </span>
            </div>
            <div class="terminal-body">
              <div id="training-screen" class="screen">
                <div class="input-row" id="training-input-row">
                  <span id="training-prompt" class="prompt"></span>
                  <textarea id="training-cmd-input" class="cmd-input" rows="1" autocomplete="off" autocapitalize="off"
                    autocorrect="off" spellcheck="false" inputmode="text"></textarea>
                  ${MOBILE_ACTIONS_HTML}
                </div>
              </div>
              <div id="training-result" class="defense-result-overlay hidden"></div>
            </div>
          </div>
          <div class="builder-window">
            <div class="builder-titlebar">
              <span class="builder-titlebar__title">COMMAND BUILDER</span>
              <div class="builder-titlebar__actions">
                <button type="button" id="training-command-builder-exec" class="cb-btn cb-btn--execute cb-btn--compact" disabled>実行</button>
                <button type="button" id="training-command-builder-cancel" class="cb-btn cb-btn--clear cb-btn--compact">取り消し</button>
              </div>
            </div>
            <div id="training-command-builder" class="command-builder-container"></div>
          </div>
        </div>
        <div id="training-mode-toggle" class="mode-toggle">
          <button type="button" class="mode-toggle__btn active" data-mode="typed">手打ち</button>
          <button type="button" class="mode-toggle__btn" data-mode="parts">パーツ選択</button>
        </div>
      </div>
      <div id="terminal-overlay" class="terminal-overlay hidden">
        <div id="window-stack" class="window-stack">
          <div id="terminal-window" class="terminal-window">
            <div id="terminal-titlebar" class="terminal-titlebar">
              <span class="terminal-titlebar__icon">&gt;_</span>
              <span class="terminal-titlebar__title">loki@gambit: ~</span>
              <span class="terminal-titlebar__controls">
                <button type="button" id="terminal-minimize-btn" class="terminal-ctrl-btn" aria-label="minimize">&#8722;</button>
                <button type="button" id="terminal-maximize-btn" class="terminal-ctrl-btn" aria-label="maximize">&#9633;</button>
                <button type="button" id="terminal-close-btn" class="terminal-ctrl-btn terminal-ctrl-btn--close" aria-label="close">&#10005;</button>
              </span>
            </div>
            <div class="terminal-body">
              <div id="screen" class="screen">
                <div class="input-row" id="input-row">
                  <span id="prompt" class="prompt"></span>
                  <textarea id="cmd-input" class="cmd-input" rows="1" autocomplete="off" autocapitalize="off"
                    autocorrect="off" spellcheck="false" inputmode="text"></textarea>
                  ${MOBILE_ACTIONS_HTML}
                </div>
              </div>
              <div id="shortcuts" class="shortcut-bar"></div>
            </div>
          </div>
          <div class="builder-window">
            <div class="builder-titlebar">
              <span class="builder-titlebar__title">COMMAND BUILDER</span>
              <div class="builder-titlebar__actions">
                <button type="button" id="command-builder-exec" class="cb-btn cb-btn--execute cb-btn--compact" disabled>実行</button>
                <button type="button" id="command-builder-cancel" class="cb-btn cb-btn--clear cb-btn--compact">取り消し</button>
              </div>
            </div>
            <div id="command-builder" class="command-builder-container"></div>
          </div>
        </div>
        <div id="mode-toggle" class="mode-toggle">
          <button type="button" class="mode-toggle__btn active" data-mode="typed">手打ち</button>
          <button type="button" class="mode-toggle__btn" data-mode="parts">パーツ選択</button>
        </div>
      </div>
      <div id="defense-overlay" class="defense-overlay hidden">
        <div class="defense-header">
          <div class="defense-header__top">
            <div class="defense-header__title">INCIDENT RESPONSE</div>
            <button type="button" id="defense-retire-btn" class="defense-retire-btn">リタイア</button>
          </div>
          <div id="defense-stage-bar" class="killchain-bar"></div>
          <div class="defense-header__meta">
            <span id="defense-stage-label"></span>
            <span id="defense-timer" class="defense-timer"></span>
          </div>
        </div>
        <div id="defense-window-stack" class="window-stack window-stack--defense">
          <div class="defense-main">
            <div id="defense-screen" class="screen defense-screen">
              <div class="input-row" id="defense-input-row">
                <span id="defense-prompt" class="prompt"></span>
                <textarea id="defense-cmd-input" class="cmd-input" rows="1" autocomplete="off" autocapitalize="off"
                  autocorrect="off" spellcheck="false" inputmode="text"></textarea>
                ${MOBILE_ACTIONS_HTML}
              </div>
            </div>
            <div id="defense-result" class="defense-result-overlay hidden"></div>
          </div>
          <div class="builder-window">
            <div class="builder-titlebar">
              <span class="builder-titlebar__title">COMMAND BUILDER</span>
              <div class="builder-titlebar__actions">
                <button type="button" id="defense-command-builder-exec" class="cb-btn cb-btn--execute cb-btn--compact" disabled>実行</button>
                <button type="button" id="defense-command-builder-cancel" class="cb-btn cb-btn--clear cb-btn--compact">取り消し</button>
              </div>
            </div>
            <div id="defense-command-builder" class="command-builder-container"></div>
          </div>
        </div>
        <div id="defense-mode-toggle" class="mode-toggle">
          <button type="button" class="mode-toggle__btn active" data-mode="typed">手打ち</button>
          <button type="button" class="mode-toggle__btn" data-mode="parts">パーツ選択</button>
        </div>
      </div>
      <div id="help-overlay" class="help-overlay hidden">
        <div class="help-window">
          <div class="help-titlebar">
            <span class="help-titlebar__title">📖 ヘルプ・コマンドマニュアル</span>
            <button type="button" id="help-close-btn" class="terminal-ctrl-btn terminal-ctrl-btn--close" aria-label="close">&#10005;</button>
          </div>
          <div id="help-body" class="help-body"></div>
        </div>
      </div>
      <div id="thought-overlay" class="thought-overlay hidden">
        <div class="thought-window">
          <div class="thought-titlebar">
            <span class="thought-titlebar__icon">&gt;_</span>
            <span class="thought-titlebar__title">root@gambit: ~</span>
          </div>
          <div id="thought-screen" class="thought-screen"></div>
        </div>
      </div>
      <canvas id="static-noise-overlay" class="static-noise-overlay hidden"></canvas>
      <div id="mission-nav-overlay" class="mission-nav-overlay hidden">
        <div id="mission-nav-window" class="mission-nav-window">
          <div class="mission-nav-titlebar">
            <span class="mission-nav-titlebar__icon">&#129517;</span>
            <span id="mission-nav-title" class="mission-nav-titlebar__title">ナビゲーション</span>
            <button type="button" id="mission-nav-collapse-btn" class="mission-nav-collapse-btn" aria-label="折りたたむ/展開する">&#9660;</button>
            <button type="button" id="mission-nav-close-btn" class="mission-nav-close-btn" aria-label="close">&#10005;</button>
          </div>
          <div id="mission-nav-screen" class="mission-nav-screen"></div>
        </div>
      </div>
      <div id="mission-clear-overlay" class="mission-clear-overlay hidden">
        <div class="mission-clear-card">
          <div id="mission-clear-label" class="mission-clear-card__label">REPORT ACCEPTED</div>
          <div id="mission-clear-title" class="mission-clear-card__title"></div>
          <div id="mission-clear-actions" class="mission-clear-card__actions hidden">
            <button type="button" id="mission-clear-close-btn" class="cb-btn cb-btn--clear">閉じる</button>
            <button type="button" id="mission-clear-mail-btn" class="cb-btn cb-btn--execute">メール画面へ</button>
          </div>
        </div>
      </div>
      <div id="mail-toast" class="mail-toast hidden">
        <div class="mail-toast__header">
          <span>&#9993;</span>
          <span>新着メール</span>
        </div>
        <div id="mail-toast-body"></div>
      </div>
      <div id="insight-toast" class="insight-toast hidden">
        <div id="insight-toast-body"></div>
      </div>
      <div id="ending-overlay" class="ending-overlay hidden">
        <div id="ending-beats" class="ending-overlay__beats"></div>
        <div id="ending-card" class="ending-overlay__card hidden">
          <div id="ending-card-title" class="ending-overlay__card-title"></div>
          <div id="ending-card-subtitle" class="ending-overlay__card-subtitle"></div>
        </div>
      </div>
    </div>
  `;
  const terminalInputRow = root.querySelector("#input-row") as HTMLElement;
  const defenseInputRow = root.querySelector("#defense-input-row") as HTMLElement;
  const trainingInputRow = root.querySelector("#training-input-row") as HTMLElement;
  return {
    appMenuBtn: root.querySelector("#app-menu-btn") as HTMLButtonElement,
    appMenu: root.querySelector("#app-menu") as HTMLElement,
    appCloseBtn: root.querySelector("#app-close-btn") as HTMLButtonElement,
    mailView: root.querySelector("#mail-view") as HTMLElement,
    chatView: root.querySelector("#chat-view") as HTMLElement,
    bankView: root.querySelector("#bank-view") as HTMLElement,
    newsView: root.querySelector("#news-view") as HTMLElement,
    trainingView: root.querySelector("#training-view") as HTMLElement,
    trainingOverlay: root.querySelector("#training-overlay") as HTMLElement,
    trainingCloseBtn: root.querySelector("#training-close-btn") as HTMLButtonElement,
    trainingWindowStack: root.querySelector("#training-window-stack") as HTMLElement,
    trainingScreen: root.querySelector("#training-screen") as HTMLElement,
    trainingTitle: root.querySelector("#training-titlebar-title") as HTMLElement,
    trainingPrompt: root.querySelector("#training-prompt") as HTMLElement,
    trainingInput: root.querySelector("#training-cmd-input") as HTMLTextAreaElement,
    trainingInputRow,
    trainingMobileExecBtn: trainingInputRow.querySelector(".mobile-exec-btn") as HTMLButtonElement,
    trainingMobileClearBtn: trainingInputRow.querySelector(".mobile-clear-btn") as HTMLButtonElement,
    trainingModeToggle: root.querySelector("#training-mode-toggle") as HTMLElement,
    trainingCommandBuilder: root.querySelector("#training-command-builder") as HTMLElement,
    trainingCommandBuilderExec: root.querySelector("#training-command-builder-exec") as HTMLButtonElement,
    trainingCommandBuilderCancel: root.querySelector("#training-command-builder-cancel") as HTMLButtonElement,
    trainingResult: root.querySelector("#training-result") as HTMLElement,
    tabTraining: root.querySelector('[data-tab="training"]') as HTMLButtonElement,
    terminalOverlay: root.querySelector("#terminal-overlay") as HTMLElement,
    terminalCloseBtn: root.querySelector("#terminal-close-btn") as HTMLButtonElement,
    terminalWindow: root.querySelector("#terminal-window") as HTMLElement,
    terminalTitlebar: root.querySelector("#terminal-titlebar") as HTMLElement,
    terminalMinimizeBtn: root.querySelector("#terminal-minimize-btn") as HTMLButtonElement,
    terminalMaximizeBtn: root.querySelector("#terminal-maximize-btn") as HTMLButtonElement,
    windowStack: root.querySelector("#window-stack") as HTMLElement,
    screen: root.querySelector("#screen") as HTMLElement,
    prompt: root.querySelector("#prompt") as HTMLElement,
    input: root.querySelector("#cmd-input") as HTMLTextAreaElement,
    inputRow: terminalInputRow,
    mobileExecBtn: terminalInputRow.querySelector(".mobile-exec-btn") as HTMLButtonElement,
    mobileClearBtn: terminalInputRow.querySelector(".mobile-clear-btn") as HTMLButtonElement,
    shortcuts: root.querySelector("#shortcuts") as HTMLElement,
    modeToggle: root.querySelector("#mode-toggle") as HTMLElement,
    commandBuilder: root.querySelector("#command-builder") as HTMLElement,
    commandBuilderExec: root.querySelector("#command-builder-exec") as HTMLButtonElement,
    commandBuilderCancel: root.querySelector("#command-builder-cancel") as HTMLButtonElement,
    tabMail: root.querySelector('[data-tab="mail"]') as HTMLButtonElement,
    tabChat: root.querySelector('[data-tab="chat"]') as HTMLButtonElement,
    tabBank: root.querySelector('[data-tab="bank"]') as HTMLButtonElement,
    tabNews: root.querySelector('[data-tab="news"]') as HTMLButtonElement,
    tabTerminal: root.querySelector('[data-tab="terminal"]') as HTMLButtonElement,
    defenseOverlay: root.querySelector("#defense-overlay") as HTMLElement,
    defenseRetireBtn: root.querySelector("#defense-retire-btn") as HTMLButtonElement,
    defenseWindowStack: root.querySelector("#defense-window-stack") as HTMLElement,
    defenseScreen: root.querySelector("#defense-screen") as HTMLElement,
    defenseStageBar: root.querySelector("#defense-stage-bar") as HTMLElement,
    defenseStageLabel: root.querySelector("#defense-stage-label") as HTMLElement,
    defenseTimer: root.querySelector("#defense-timer") as HTMLElement,
    defenseModeToggle: root.querySelector("#defense-mode-toggle") as HTMLElement,
    defenseCommandBuilder: root.querySelector("#defense-command-builder") as HTMLElement,
    defenseCommandBuilderExec: root.querySelector("#defense-command-builder-exec") as HTMLButtonElement,
    defenseCommandBuilderCancel: root.querySelector("#defense-command-builder-cancel") as HTMLButtonElement,
    defenseInputRow,
    defenseMobileExecBtn: defenseInputRow.querySelector(".mobile-exec-btn") as HTMLButtonElement,
    defenseMobileClearBtn: defenseInputRow.querySelector(".mobile-clear-btn") as HTMLButtonElement,
    defenseInput: root.querySelector("#defense-cmd-input") as HTMLTextAreaElement,
    defensePrompt: root.querySelector("#defense-prompt") as HTMLElement,
    defenseResult: root.querySelector("#defense-result") as HTMLElement,
    helpOverlay: root.querySelector("#help-overlay") as HTMLElement,
    helpBody: root.querySelector("#help-body") as HTMLElement,
    helpCloseBtn: root.querySelector("#help-close-btn") as HTMLButtonElement,
    thoughtOverlay: root.querySelector("#thought-overlay") as HTMLElement,
    thoughtScreen: root.querySelector("#thought-screen") as HTMLElement,
    staticNoiseCanvas: root.querySelector("#static-noise-overlay") as HTMLCanvasElement,
    missionNavOverlay: root.querySelector("#mission-nav-overlay") as HTMLElement,
    missionNavWindow: root.querySelector("#mission-nav-window") as HTMLElement,
    missionNavTitle: root.querySelector("#mission-nav-title") as HTMLElement,
    missionNavScreen: root.querySelector("#mission-nav-screen") as HTMLElement,
    missionNavCloseBtn: root.querySelector("#mission-nav-close-btn") as HTMLButtonElement,
    missionNavCollapseBtn: root.querySelector("#mission-nav-collapse-btn") as HTMLButtonElement,
    missionClearOverlay: root.querySelector("#mission-clear-overlay") as HTMLElement,
    missionClearLabel: root.querySelector("#mission-clear-label") as HTMLElement,
    missionClearTitle: root.querySelector("#mission-clear-title") as HTMLElement,
    missionClearActions: root.querySelector("#mission-clear-actions") as HTMLElement,
    missionClearCloseBtn: root.querySelector("#mission-clear-close-btn") as HTMLButtonElement,
    missionClearMailBtn: root.querySelector("#mission-clear-mail-btn") as HTMLButtonElement,
    mailToast: root.querySelector("#mail-toast") as HTMLElement,
    mailToastBody: root.querySelector("#mail-toast-body") as HTMLElement,
    insightToast: root.querySelector("#insight-toast") as HTMLElement,
    insightToastBody: root.querySelector("#insight-toast-body") as HTMLElement,
    endingOverlay: root.querySelector("#ending-overlay") as HTMLElement,
    endingBeats: root.querySelector("#ending-beats") as HTMLElement,
    endingCard: root.querySelector("#ending-card") as HTMLElement,
    endingCardTitle: root.querySelector("#ending-card-title") as HTMLElement,
    endingCardSubtitle: root.querySelector("#ending-card-subtitle") as HTMLElement,
  };
}

/** HTMLAudioElementの音量を滑らかに0まで下げてから停止する(Web Audioと違い自動でのGain操作ができないため手動で刻む)。 */
function fadeOutAudio(el: HTMLAudioElement, durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    const steps = 12;
    const stepMs = durationMs / steps;
    const startVolume = el.volume;
    let i = 0;
    const id = setInterval(() => {
      i++;
      el.volume = Math.max(0, startVolume * (1 - i / steps));
      if (i >= steps) {
        clearInterval(id);
        el.pause();
        el.currentTime = 0;
        el.volume = startVolume;
        resolve();
      }
    }, stepMs);
  });
}

/**
 * ENTERタップ後の「サイバー空間に潜り込む」演出を、2段階に分けて再生する。
 * 1. diving: 中心から放射状に広がる文字のトンネルがじわっと形成され、画面いっぱいに広がる
 * 2. fading: トンネルが画面を満たした状態からゆっくり暗転する
 * この後、タイトル画面を隠してデスクトップ画面の起動シーケンス(PCが立ち上がる演出)へつながる。
 *
 * BGMは「タイトル画面=専用のmp3(titleBgm)」「ゲームプレイ=手続き的に合成するBgmEngine」で
 * 使い分ける。ENTERタップはブラウザの自動再生制限を満たす「ユーザー操作」でもあるため、
 * ここでmp3の再生開始と、BgmEngine(無音のままAudioContextだけ起動、詳細は`BgmEngine.start`
 * 参照)の初期化を両方行う。潜り込み演出が終わってゲームプレイへ入る瞬間に、mp3をフェードアウト
 * させながらBgmEngineをフェードイン(`reveal`)し、クロスフェードする。
 */
interface TitleScreenOptions {
  /** セーブがある = CONTINUE ボタンを出す(`docs/15` item 11)。 */
  hasSave: boolean;
  /** CONTINUE / NEW GAME どちらかで潜り込み演出が終わったら呼ばれる。
   *  `mode` が "new" のとき `playerName` は入力された識別名(空文字可)。 */
  onStart: (mode: "continue" | "new", playerName: string) => void;
  bgm: BgmEngine;
  titleBgm: HTMLAudioElement | null;
  /** 隠しコマンド`teston`が入力された瞬間に呼ばれる(2026-07-29新設、ユーザー要望)。 */
  onTestModeActivated: () => void;
}

function setupTitleScreen(opts: TitleScreenOptions): void {
  const { hasSave, onStart, bgm, titleBgm, onTestModeActivated } = opts;
  const titleView = document.getElementById("title-view");
  const canvas = document.getElementById("matrix-bg");
  const startButton = document.getElementById("start-button"); // NEW GAME
  const continueButton = document.getElementById("continue-button");
  const titleMenu = document.getElementById("title-menu");
  const nameTerminal = document.getElementById("name-terminal");
  const nameTerminalScreen = document.getElementById("name-terminal-screen");
  const nameTerminalRow = document.getElementById("name-terminal-row");
  const nameTerminalInput = document.getElementById("name-terminal-input") as HTMLInputElement | null;
  const diveFade = document.getElementById("dive-fade");
  const titleHeading = document.querySelector(".title-heading");
  if (
    !titleView ||
    !(canvas instanceof HTMLCanvasElement) ||
    !startButton ||
    !diveFade ||
    !continueButton ||
    !titleMenu ||
    !nameTerminal ||
    !nameTerminalScreen ||
    !nameTerminalRow ||
    !nameTerminalInput
  ) {
    return;
  }

  if (hasSave) continueButton.classList.remove("hidden");

  const rain = new MatrixRain(canvas);
  rain.start();

  // 隠しコマンド`teston`(2026-07-29新設): タイトル画面表示中にキーボードで
  // 「teston」と打つと(入力欄は表示しない)、全ミッションの受信トレイゲーティングを
  // 解除するテストモードが起動する。ゲーム画面には一切表示されない、開発者向けの
  // 隠しコマンドという位置づけ(画面上のヒント・入力欄は意図的に設けない)。
  const TEST_MODE_CODE = "teston";
  let testModeKeyBuffer = "";
  const handleTestModeKeydown = (e: KeyboardEvent) => {
    if (e.key.length !== 1) return;
    if (e.target === nameTerminalInput) return; // 識別名の入力欄への打鍵はテストコードに数えない
    testModeKeyBuffer = (testModeKeyBuffer + e.key.toLowerCase()).slice(-TEST_MODE_CODE.length);
    if (testModeKeyBuffer === TEST_MODE_CODE) {
      testModeKeyBuffer = "";
      onTestModeActivated();
      // 隠しコマンドが成功したか分かりづらい、というユーザー指摘への対応。文言は増やさず、
      // タイトル文字を赤く染めるだけの控えめな確認手段にする(隠しコマンドという性質を保つ)。
      titleHeading?.classList.add("title-heading--test-mode");
      console.info("[test mode] all missions unlocked");
    }
  };
  document.addEventListener("keydown", handleTestModeKeydown);

  // ページを開いた瞬間からタイトルBGMを音ありで鳴らし始めたい。ただしブラウザの自動再生
  // 制限により、ユーザー操作なしの音量ありplay()が許可されるとは限らない。そこで:
  //   1. まず「音あり」での自動再生を試みる(許可される環境では表示直後から鳴る)。
  //   2. 拒否された場合だけ、従来どおり「ミュートでの自動再生(多くのブラウザで常に許可される)」に
  //      切り替え、最初のユーザー操作(タップ/クリック/キー入力いずれか)でミュートを解除する。
  // どちらの経路でも先に読み込み・デコードを済ませておけるため、「初回再生特有の遅延で
  // ENTER後に手続き的BGMと二重に鳴ってしまう」問題は起きない(ENTERクリック時に初めてplay()
  // するとデコードが間に合わず、潜り込み演出の終わりにタイトル曲がやっと聞こえ始めて重なる)。
  // pointerdown/keydownどちらか一方が発火したら、もう一方の待ち受けも確実に解除する
  // (2026-07-29修正: 実機スマホで発見した不具合の原因)。以前は`{once: true}`を
  // pointerdown/keydownそれぞれに個別に付けていたため、例えばENTERをタップして
  // pointerdown側だけが自己解除された場合、keydown側のリスナーが`document`に
  // 残り続けてしまっていた。TERMINALはコマンド入力のたびにkeydownが発生するゲームのため、
  // ゲームプレイ中の最初のキー入力でこの残留リスナーが誤発火し、`fadeOutAudio`で
  // 一時停止済みのはずのtitleBgmを`play()`し直してしまい、「タイトルBGMがプレイ中も
  // 流れっぱなしになる(PWAをバックグラウンドに回しても止まらない)」不具合を起こしていた。
  let removeUnmuteListeners: (() => void) | null = null;
  if (titleBgm) {
    titleBgm.loop = true;
    titleBgm.volume = 0.6;
    titleBgm.muted = false;
    void titleBgm.play().catch(() => {
      // 音ありの自動再生が拒否された環境向けのフォールバック: ミュートで再生だけ先に始めておき、
      // 最初のユーザー操作でミュートを解除する(それでも拒否する極端な環境向けに、ENTERクリック時にも再試行する)。
      titleBgm.muted = true;
      void titleBgm.play().catch(() => {
        /* ミュート自動再生すら拒否する環境向け。以降のunmute()内のフォールバックに任せる。 */
      });
      // ミュート自動再生自体が拒否され、titleBgmがpausedのまま止まっている環境がある。
      // その場合、muted解除だけでは音は出ないため、ユーザー操作(ここではpointerdown/keydown)の
      // 中でplay()を明示的に再試行する。これによりENTERタップ以外の最初の操作でも鳴り始める。
      const unmute = () => {
        document.removeEventListener("pointerdown", unmute);
        document.removeEventListener("keydown", unmute);
        titleBgm.muted = false;
        if (titleBgm.paused) {
          void titleBgm.play().catch(() => {
            /* それでも拒否される場合はENTERクリック時のフォールバックに任せる。 */
          });
        }
      };
      document.addEventListener("pointerdown", unmute);
      document.addEventListener("keydown", unmute);
      removeUnmuteListeners = () => {
        document.removeEventListener("pointerdown", unmute);
        document.removeEventListener("keydown", unmute);
      };
    });
  }

  // CONTINUE / NEW GAME どちらから来ても、共通の「潜り込み」演出を1回だけ再生してから `then` を呼ぶ。
  let dived = false;
  const beginDive = (then: () => void): void => {
    if (dived) return;
    dived = true;
    document.removeEventListener("keydown", handleTestModeKeydown);
    // タイトル画面の役目はここで終わるため、BGMフォールバックがゲームプレイ中に誤発火しないよう外す。
    removeUnmuteListeners?.();
    bgm.start();
    if (titleBgm) {
      titleBgm.muted = false;
      if (titleBgm.paused) {
        titleBgm.currentTime = 0;
        void titleBgm.play().catch(() => {
          /* 自動再生が拒否された場合でもゲーム進行自体は妨げない */
        });
      }
    }

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reducedMotion) {
      rain.stop();
      rain.clear();
      titleView.classList.add("hidden");
      if (titleBgm) void fadeOutAudio(titleBgm, 300);
      bgm.reveal();
      then();
      return;
    }

    titleView.classList.add("diving");
    rain.accelerate();

    void (async () => {
      await sleep(1200); // トンネルが急に始まらず、じわっと立ち上がる
      await sleep(350); // 画面いっぱいに広がった状態をひと呼吸見せる

      titleView.classList.add("fading");
      if (titleBgm) void fadeOutAudio(titleBgm, 600); // 暗転(600ms)にあわせてタイトル曲もクロスフェードで消す
      bgm.reveal();
      await sleep(600); // ゆっくり暗転する

      rain.stop();
      rain.clear();
      titleView.classList.add("hidden");
      then();
    })();
  };

  continueButton.addEventListener("click", () => beginDive(() => onStart("continue", "")));

  // NEW GAME: 潜り込み演出のあと、いつものターミナル画面に寄せた識別名入力画面へ。
  // ここで Enter を押すとデスクトップ起動シーケンスへ進む(空欄なら既定表記のまま)。
  const showNameTerminal = (): void => {
    const introLines = [
      "LOKI OS 3.1.4",
      "new session — no user profile on this device.",
      ...(hasSave ? ["warning: 既存の進行は、この新規セッションで上書きされます。"] : []),
      "",
      "識別名を入力してください（空欄可）。Enter で開始します。",
    ];
    let i = 0;
    const typeNext = () => {
      if (i >= introLines.length) {
        nameTerminalInput.focus();
        return;
      }
      const line = document.createElement("div");
      line.className = "name-terminal__line";
      if (introLines[i].startsWith("warning:")) line.classList.add("name-terminal__line--warn");
      line.textContent = introLines[i];
      nameTerminalScreen.insertBefore(line, nameTerminalRow);
      nameTerminalScreen.scrollTop = nameTerminalScreen.scrollHeight;
      i += 1;
      window.setTimeout(typeNext, 110);
    };
    nameTerminal.classList.remove("hidden");
    typeNext();
  };

  startButton.addEventListener("click", () => {
    titleMenu.classList.add("hidden");
    beginDive(showNameTerminal);
  });

  let nameSubmitted = false;
  nameTerminalInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || nameSubmitted) return;
    e.preventDefault();
    nameSubmitted = true;
    const name = nameTerminalInput.value.trim();
    // 打ったコマンド行のように、入力を確定表示してから遷移する。
    const echo = document.createElement("div");
    echo.className = "name-terminal__line";
    echo.textContent = `identify:~$ ${name}`;
    nameTerminalScreen.insertBefore(echo, nameTerminalRow);
    nameTerminalRow.classList.add("hidden");
    window.setTimeout(() => {
      nameTerminal.classList.add("hidden");
      onStart("new", name);
    }, 400);
  });
}

// (Phase 5 Step 2+3: playMemoryHintSequence(旧ボス3クリア直後の /root/memory 探索への
//  唯一の手がかり独白)は、ボス3ストーリートリガーの撤去に伴い呼び出し元が消えたため削除。
//  /root/memory の BRIDGE / WINDOW 証拠(Phase 4)へのナッジは現状ゲーム内に無い。
//  「K04 後に再探索」の文脈づけ(`docs/15` Phase 5 送り)で作り直す。)

/**
 * ラスボス勝利直後、到達エンディングを判定して内的独白(`ENDING_SCRIPTS[ending].monologue`)を
 * ThoughtWindow で流す。判定は `resolveEnding()`(`src/state/gameState.ts`、v2 `docs/10`「Final優先」):
 *   CONTRACTOR > TRUE > SUCCESSOR > NORMAL。
 * 独白の後は `runEndingEpilogue` がルート固有の締め(残金振込 / UI 消滅 / 扉ノック)+ タイトルカードを出す。
 * 文面は `src/ui/endingOverlay.ts` の `ENDING_SCRIPTS` に集約(仮。微調整はそこを直すだけ)。
 */
async function playEndingSequence(
  gameState: GameState,
  thoughts: ThoughtWindow,
): Promise<Ending> {
  const ending = resolveEnding(gameState);
  thoughts.clear();
  await sleep(1000);
  for (const line of ENDING_SCRIPTS[ending].monologue) {
    await thoughts.playLine(line);
    await sleep(1100);
  }
  await sleep(600);
  thoughts.hide();
  return ending;
}

interface EndingEpilogueDeps {
  endingOverlay: EndingOverlay;
  bank: BankManager;
  chat: ChatManager;
  /** TRUE で表層 UI(ヘッダ + 各ビュー)を畳む。overlay が全画面を覆うので視覚的な保険。 */
  hideShell: () => void;
  /** 到達エンディングを1周ぶんの記録として MetaProgress に積む(`docs/15` item 11)。 */
  onEnding: (ending: Ending) => void;
}

/**
 * エンディング独白の後、ルート固有の締め演出 + タイトルカードを出す(`docs/15` §11 item 10)。
 * Final から到達する2経路(通常勝利・CONTRACTOR スキップ)のどちらからも同じ関数を通す。
 * 演出の文面は `ENDING_SCRIPTS`(`src/ui/endingOverlay.ts`)、副作用の金額 / CHAT 文面はここに置く
 * (いずれも仮。トーン監修は別途)。
 */
async function runEndingEpilogue(ending: Ending, deps: EndingEpilogueDeps): Promise<void> {
  deps.onEnding(ending);
  if (ending === "contractor") {
    // CONTRACTOR: 残金振込 → Gareth から次の案件(`docs/13`。金額 / 文面は仮)。
    deps.bank.deposit("Gareth 最終案件 残金", 18000);
    deps.chat.addMessage("gig-broker", "残り、振り込んだ。確認しておけ。次のが1件ある。急ぎだ。");
  } else if (ending === "true") {
    // TRUE: 表層 UI を畳む(`docs/08`「MAIL/CHAT/BANK/NEWS/OBJECTIVE と Insight も消える」)。
    deps.hideShell();
  }
  await deps.endingOverlay.play(ENDING_SCRIPTS[ending]);
}

function main(): void {
  const root = document.getElementById("app");
  if (!root) return;

  // テストモード(隠しコマンド`teston`、2026-07-29新設、ユーザー要望)。タイトル画面で
  // 「teston」と打つと有効になり、受信トレイのゲーティングを解除する(プレイテストのたびに
  // 序盤ミッションから積み直す手間を省くため)。画面上には一切表示しない。フラグの実体は
  // `MissionManager.testModeUnlockAll`に置き、MailViewとTERMINALの`missions`コマンドが
  // 同じ判定元(`MissionManager.isInboxVisible`)を共有する(2026-09-06、fixメモ D-2対応)。

  const {
    appMenuBtn,
    appMenu,
    appCloseBtn,
    mailView,
    chatView,
    bankView,
    newsView,
    trainingView,
    trainingOverlay,
    trainingCloseBtn,
    trainingWindowStack,
    trainingScreen,
    trainingTitle,
    trainingPrompt,
    trainingInput,
    trainingInputRow,
    trainingMobileExecBtn,
    trainingMobileClearBtn,
    trainingModeToggle,
    trainingCommandBuilder,
    trainingCommandBuilderExec,
    trainingCommandBuilderCancel,
    trainingResult,
    tabTraining,
    terminalOverlay,
    terminalCloseBtn,
    terminalWindow,
    terminalTitlebar,
    terminalMinimizeBtn,
    terminalMaximizeBtn,
    windowStack,
    screen,
    prompt,
    input,
    inputRow,
    mobileExecBtn,
    mobileClearBtn,
    shortcuts,
    modeToggle,
    commandBuilder,
    commandBuilderExec,
    commandBuilderCancel,
    tabMail,
    tabChat,
    tabBank,
    tabNews,
    tabTerminal,
    defenseOverlay,
    defenseRetireBtn,
    defenseWindowStack,
    defenseScreen,
    defenseStageBar,
    defenseStageLabel,
    defenseTimer,
    defenseModeToggle,
    defenseCommandBuilder,
    defenseCommandBuilderExec,
    defenseCommandBuilderCancel,
    defenseInputRow,
    defenseMobileExecBtn,
    defenseMobileClearBtn,
    defenseInput,
    defensePrompt,
    defenseResult,
    helpOverlay,
    helpBody,
    helpCloseBtn,
    thoughtOverlay,
    thoughtScreen,
    staticNoiseCanvas,
    missionNavOverlay,
    missionNavWindow,
    missionNavTitle,
    missionNavScreen,
    missionNavCloseBtn,
    missionNavCollapseBtn,
    missionClearOverlay,
    missionClearLabel,
    missionClearTitle,
    missionClearActions,
    missionClearCloseBtn,
    missionClearMailBtn,
    mailToast,
    mailToastBody,
    insightToast,
    insightToastBody,
    endingOverlay,
    endingBeats,
    endingCard,
    endingCardTitle,
    endingCardSubtitle,
  } = buildLayout(root);

  const session = new SessionState(createInitialFileSystem());
  const missions = new MissionManager();
  const chatManager = new ChatManager();
  const bankManager = new BankManager();
  const newsManager = new NewsManager();
  const trainingManager = new TrainingManager();
  // 上級者フラグ・検知ゲージ等の新規状態の集約先(design memo「セーブ・ニューゲーム」参照)。
  const gameState = new GameState();
  // オートセーブ / ロード / 周回(`docs/15` §11 item 11)。`gameStarted` が true になって初めて保存する
  // (タイトル画面のセットアップ中に走る showView("mail") で空のセーブを作らないためのガード)。
  const saveManager = new SaveManager({
    gameState,
    session,
    missions,
    bank: bankManager,
    chat: chatManager,
    training: trainingManager,
    news: newsManager,
  });
  let gameStarted = false;
  /** いま表示中のビュー。スマホの「戻る」スワイプの分岐に使う。 */
  let currentView: ViewName = "mail";
  const helpView = new HelpView(helpOverlay, helpBody, helpCloseBtn, [...COMMANDS.values()]);
  const thoughts = new ThoughtWindow({ overlayEl: thoughtOverlay, screenEl: thoughtScreen });
  const staticNoise = new StaticNoiseOverlay(staticNoiseCanvas);
  const missionClearFx = new MissionClearOverlay({
    overlayEl: missionClearOverlay,
    labelEl: missionClearLabel,
    titleEl: missionClearTitle,
    actionsEl: missionClearActions,
    closeBtnEl: missionClearCloseBtn,
    mailBtnEl: missionClearMailBtn,
  });
  const mailToastView = new MailToastView({ toastEl: mailToast, bodyEl: mailToastBody });
  // ラスボス決着後のエンディング提示(`docs/15` §11 item 10。文面は `ENDING_SCRIPTS`)。
  const endingFx = new EndingOverlay({
    overlayEl: endingOverlay,
    beatsEl: endingBeats,
    cardEl: endingCard,
    cardTitleEl: endingCardTitle,
    cardSubtitleEl: endingCardSubtitle,
  });
  const endingDeps: EndingEpilogueDeps = {
    endingOverlay: endingFx,
    bank: bankManager,
    chat: chatManager,
    hideShell: () => root.classList.add("ending-shell-hidden"),
    onEnding: (ending) => {
      // 1周ぶんの要約を MetaProgress へ(`docs/06`)。
      // ゲーム内にまだ存在しない「選択」は仮値で埋めない(Hiro 指示 2026-09-07):
      // - majorRelationshipChoices / majorActionChoices … 対応する選択機構が無いので空。
      // 実装済みの選択(afterWorkDestination = Ch6 の Jack CHAT)は実値をコピーする。
      saveManager.appendRun({
        ending,
        playerName: gameState.data.playerName,
        majorRelationshipChoices: {},
        majorActionChoices: {},
        trueDiscoveries: Object.entries(gameState.data.trueEvidence)
          .filter(([, v]) => v)
          .map(([k]) => k),
        successorDiscoveries: [...gameState.data.observedTraceArtifacts],
        afterWorkDestination: gameState.data.afterWorkDestination ?? null,
      });
      // この周は終わった。現在プレイのオートセーブは消す(記録は MetaProgress 側に残る)。
      // 以後 gameStarted 経由の scheduleSave も無効化して、エンディング後の状態を書き戻さない。
      gameStarted = false;
      saveManager.clearSave();
    },
  };
  // 正式完了(`finalizeMission` / `markObjectiveSatisfied`)へ渡す共通コンテキスト。
  const missionFinalizeCtx: MissionFinalizeContext = {
    gameState,
    depositToBank: (label, amount) => bankManager.deposit(label, amount),
    sendChat: (channelId, text) => chatManager.addMessage(channelId, text),
    startChatSequence: (channelId, id, npcLines) =>
      chatManager.startSequence(channelId, {
        id,
        steps: npcLines.map((text) => ({ from: "npc", text, advance: "tap" })),
      }),
  };
  // True Endの証拠を初めて観測したときの一言解釈(`docs/08` Insight Notification、Phase 4)。
  const insightView = new InsightNotificationView({ toastEl: insightToast, bodyEl: insightToastBody });
  // ミッション完了時のMission Clear演出→次ミッション受信ポップ(2026-07-28新設、
  // ユーザー要望4/6対応)。submit()/completeRootEscalation()/markCompleted()の
  // 3経路すべてがこの1箇所に集約される(design memo参照)。ショック演出・ボス戦突入・
  // エンディング分岐など専属の演出が控えているミッション(skipCompletionFx)ではスキップする。
  missions.onMissionCompleted((mission) => {
    if (mission.skipCompletionFx) return;
    void (async () => {
      const choice = await missionClearFx.show(mission.title, missionClearLabelFor(mission));
      const unlocked = missions.missions.filter((m) => m.requiresMissionId === mission.id);
      mailToastView.show(
        unlocked.map((m) => ({
          fromName: m.mail.fromName,
          subject: m.mail.subject,
          preview: m.mail.preview,
        })),
      );
      // 「メール画面へ」が選ばれた場合のみMAILへ遷移する。「閉じる」はTERMINALに留まる
      // (このコールバック自体、TERMINALでsubmitした直後に発火するため何もしなければ
      // 元のTERMINAL画面のまま、2026-07-31新設、ユーザー要望3)。
      if (choice === "mail") showView("mail");
    })();
  });
  // ミッション完了に紐づくコンテンツ副作用(Mission Clear 演出とは別系統。skipCompletionFx に
  // 関係なく走らせる)。M02 完了で M03 が読む所見の下書きをローカルへ書き出す。初期 VFS に
  // 置くと M02 を解く前に所見が読めてしまうため、ここで動的生成する。
  // あわせて、ミッションに `insightOnComplete` があれば Insight Notification(`docs/08` P5)を
  // 出す。id 決め打ちの分岐にはせず、フィールドの有無だけで発火する汎用フック。
  missions.onMissionCompleted((mission) => {
    if (mission.id === "m02-open-port") {
      session.baseVfs.writeFile(INCIDENT_DRAFT_PATH, INCIDENT_DRAFT);
    }
    if (mission.insightOnComplete) {
      insightView.show(mission.insightOnComplete);
    }
  });
  // ミッション完了は取りこぼしたくない節目なのでオートセーブを即スケジュールする(`docs/15` item 11)。
  // あわせて Gareth chain の「スルー」判定をここで行う(`docs/13` / `docs/15` §9)。本編スパインの
  // checkpoint = 非 gig ミッションを1本完了した時点で、受注可能な Gareth gig を放置していたら skip。
  missions.onMissionCompleted((mission) => {
    if (!gameStarted) return;
    saveManager.scheduleSave();
    if (mission.isGig) return; // gig 自体の完了は checkpoint ではない(スルーの逆)
    const d = gameState.data;
    if (d.garethChainStatus === "arrest_pending") {
      // arrest_pending のまま次の checkpoint を越えた = 逮捕成立。Gareth OFFLINE。
      if (advanceGarethArrest(gameState)) {
        missions.retireUnstartedGigs();
        chatManager.addMessage(
          "gig-broker",
          "……こっちの都合で、しばらく連絡できなくなる。受けかけの話は無し。あとは自分でやれ。",
        );
        newsManager.addArticle({
          id: "broker-arrest",
          headline: "技術仲介業の男を逮捕 無許可のアクセス取引に関与か",
          category: "SECURITY",
          timestamp: "たった今",
          body: [
            "警察は、企業ネットワークへの不正なアクセス権を売買していたとして、独立系の技術仲介業を営む男を逮捕したと発表した。",
            "男は複数の案件を仲介し、実行役に作業を再委託していたとみられる。捜査当局は関係先の記録を精査している。",
          ],
        });
        saveManager.scheduleSave();
      }
    } else if (d.garethChainStatus === "active" && missions.hadPendingGigBeforeLastCompletion()) {
      // この完了によって初めて可視化された gig(例: C04 完了で出現する G_KEY)は skip 扱いにしない。
      recordGarethSkip(gameState);
      saveManager.scheduleSave();
    }
  });
  const missionNav = new MissionNav({
    overlayEl: missionNavOverlay,
    windowEl: missionNavWindow,
    titleEl: missionNavTitle,
    screenEl: missionNavScreen,
    closeBtnEl: missionNavCloseBtn,
    collapseBtnEl: missionNavCollapseBtn,
  });
  // 各モードの初回ミッションでのみナビゲーション窓を自動表示する(2026-07-28新設、
  // ユーザー要望)。攻撃系=ミッション0(onboarding)+探索チュートリアル(oliver-archive-hunt)、
  // 防御系=入門編(defense-tutorial)+初回の訓練(defense-drill-1)。
  // TRAININGは既存のヒントUI(判断のポイントカード等)がすでにこの役割を担っているため対象外。
  const NAV_MISSION_IDS = new Set(["onboarding", "oliver-archive-hunt", "defense-tutorial", "defense-drill-1"]);
  // 検知ゲージの自然減衰(design memo「検知ゲージの仕様確定」参照)。「急ぐと危ないが、
  // 少し待てば回復する」というトレードオフを表す。scansByTarget(対象ごとの累積回数)は
  // 減衰しない(一度目をつけられた相手は、以後も警戒されやすいまま)。
  setInterval(() => decayDetectionGauge(gameState, 15), 20000);

  const defenseConsole = new DefenseConsole({
    screenEl: defenseScreen,
    stageBarEl: defenseStageBar,
    stageLabelEl: defenseStageLabel,
    timerEl: defenseTimer,
    modeToggleEl: defenseModeToggle,
    windowStackEl: defenseWindowStack,
    builderContainerEl: defenseCommandBuilder,
    builderExecuteBtn: defenseCommandBuilderExec,
    builderCancelBtn: defenseCommandBuilderCancel,
    inputRowEl: defenseInputRow,
    inputEl: defenseInput,
    promptEl: defensePrompt,
    resultOverlayEl: defenseResult,
    mobileExecBtn: defenseMobileExecBtn,
    mobileClearBtn: defenseMobileClearBtn,
    // gameState は AEGIS Final の trace / connect がルート確定に使う(Phase 5)。
  }, gameState);

  const terminal = new Terminal(screen, input, prompt, session, missions, chatManager, bankManager, {
    modeToggleEl: modeToggle,
    windowStackEl: windowStack,
    builderContainerEl: commandBuilder,
    builderExecuteBtn: commandBuilderExec,
    builderCancelBtn: commandBuilderCancel,
    shortcutsEl: shortcuts,
    inputRowEl: inputRow,
    mobileExecBtn,
    mobileClearBtn,
  }, gameState, () => helpView.open(), thoughts, staticNoise, insightView);
  // (Phase 5 Step 2+3: 旧 onShockSequenceComplete / onBoss2SequenceComplete /
  //  onBoss3SequenceComplete のコールバックは撤去。ショック演出は K04 THE GAMBIT の
  //  防御戦クリア onFinish(下の MailView コールバック)から `terminal.playShockSequence` を
  //  直接呼ぶ。M08 / M12 は仮ミッションとして汎用の防御コンソールフローに乗る。)

  const trainingConsole = new TrainingConsole({
    screenEl: trainingScreen,
    titleEl: trainingTitle,
    modeToggleEl: trainingModeToggle,
    windowStackEl: trainingWindowStack,
    builderContainerEl: trainingCommandBuilder,
    builderExecuteBtn: trainingCommandBuilderExec,
    builderCancelBtn: trainingCommandBuilderCancel,
    inputRowEl: trainingInputRow,
    inputEl: trainingInput,
    promptEl: trainingPrompt,
    resultOverlayEl: trainingResult,
    mobileExecBtn: trainingMobileExecBtn,
    mobileClearBtn: trainingMobileClearBtn,
  }, trainingManager);

  renderShortcutBar(shortcuts, terminal);

  /** TERMINAL / TRAINING / DEFENSE の3コンソールに、いまの状態を反映する共通処理。 */
  const allConsoles = [terminal, trainingConsole, defenseConsole];
  const applyAssistanceToConsoles = (): void => {
    for (const c of allConsoles) c.applyAssistanceMode(gameState.data.assistanceMode);
  };

  // 画面幅がスマホ幅の境界をまたいだとき(PC ⇄ スマホ、画面回転を含む)に、各コンソールの
  // モード切替バー表示と実効入力モードを取り直す。スマホ幅では手打ちを封じて parts に固定、
  // PC 幅へ戻れば(guided なら)最後に選んでいたモードへ復帰する。
  onNarrowViewportChange(() => {
    for (const c of allConsoles) c.refreshResponsiveMode();
  });

  function showView(view: ViewName): void {
    currentView = view;
    // 防御中に他の画面へ移動した場合、バックグラウンドでキルチェーンが走り続けないよう停止する
    // (リタイアボタンを使わずMAIL/TERMINALタブで離れた場合の安全策)。
    if (view !== "defense") {
      defenseConsole.stop();
    }
    // ナビゲーション窓はTERMINAL/DEFENSEの上に浮かぶ想定のため、それ以外へ移動したら隠す
    // (2026-07-28新設)。
    if (view !== "terminal" && view !== "defense") {
      missionNav.hide();
    }
    // メール/チャット/銀行/ニュース/トレーニング画面は常時マウントしたまま（PCのデスクトップのように
    // 背景表示を維持する）。背景レイヤーはMAIL/CHAT/BANK/NEWS/TRAININGで排他。TERMINAL/DEFENSEは
    // その上に浮かぶ窓なので開いている間の背景は常にMAIL、TRAINING-CONSOLEは常にTRAININGにする
    // (どちらも「起動元の一覧画面」がウィンドウの外に見えている状態にするため)。
    const backdrop: "mail" | "chat" | "bank" | "news" | "training" =
      view === "terminal" || view === "defense" ? "mail" : view === "training-console" ? "training" : view;
    terminalOverlay.classList.toggle("hidden", view !== "terminal");
    defenseOverlay.classList.toggle("hidden", view !== "defense");
    trainingOverlay.classList.toggle("hidden", view !== "training-console");
    mailView.classList.toggle("hidden", backdrop !== "mail");
    chatView.classList.toggle("hidden", backdrop !== "chat");
    bankView.classList.toggle("hidden", backdrop !== "bank");
    newsView.classList.toggle("hidden", backdrop !== "news");
    trainingView.classList.toggle("hidden", backdrop !== "training");
    const windowTitle = document.getElementById("app-window-title");
    if (windowTitle) windowTitle.textContent = `${view === "training-console" ? "TRAINING" : view.toUpperCase()} — LOKI OS`;
    tabMail.classList.toggle("active", view === "mail");
    tabChat.classList.toggle("active", view === "chat");
    tabBank.classList.toggle("active", view === "bank");
    tabNews.classList.toggle("active", view === "news");
    tabTraining.classList.toggle("active", view === "training" || view === "training-console");
    tabTerminal.classList.toggle("active", view === "terminal");
    mail.render();
    chat.render();
    bank.render();
    news.render();
    training.render();
    // 画面遷移のたびにオートセーブをスケジュールする(実書き込みは 500ms デバウンス、`docs/15` item 11)。
    if (gameStarted) saveManager.scheduleSave();
    // 初期状態ではフォーカスを当てない(スマホでソフトキーボードが不用意に開くのを防ぐ)。
    // タップして初めてフォーカスされる。
  }

  // ターミナルは背景のメール画面を暗くしない浮き窓として振る舞う。
  // ウィンドウの外側(見えているメール画面部分)をタップするとMAILに切り替える。
  terminalOverlay.addEventListener("click", (e) => {
    // タイトルバーをドラッグしてリリースした直後のclickイベント(mousedown/mouseupが
    // 同一要素上で発生するため発火する)がterminalOverlayまでバブリングしてMAILへ
    // 遷移してしまうのを防ぐ(2026-07-28新設、ユーザー要望2対応、advisor指摘)。
    if (terminalDragJustEnded) {
      terminalDragJustEnded = false;
      return;
    }
    if (e.target === terminalOverlay) {
      showView("mail");
    } else {
      // コマンド出力の早送りは画面(出力)側のタップで行う(ConsoleBase)。ここに置くと、
      // COMMAND BUILDER の「実行」のタップまで早送りとして効いてしまう。
      terminal.skipThoughts();
      terminal.focus();
    }
  });
  // タイトルバーの閉じるボタン(×)でもMAILへ戻れるようにする(Linux風ウィンドウ操作)。
  // stopPropagationしないと、クリックが親のterminalOverlayへバブリングし、MAILへ遷移して
  // 表示上は消えたはずのターミナル入力欄へfocus()が呼ばれてしまう(モバイルでキーボードが
  // 意図せず開き直る不具合の原因になっていた)。
  terminalCloseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    showView("mail");
  });
  // TERMINALウィンドウのドラッグ移動・最小化・最大化(2026-07-28新設、ユーザー要望2)。
  // ウィンドウの位置はtransform: translate(x, y)で管理する(position: absoluteにすると
  // window-stackのflexレイアウト——パーツ選択モードでのbuilder-windowとの上下50/50分割——の
  // 基準点が崩れてしまうため、advisor指摘)。デスクトップ幅(700pxより広い)限定の機能とし、
  // モバイルではドラッグで画面外に迷い込むと復帰しづらいため無効化する。
  let terminalDragX = 0;
  let terminalDragY = 0;
  let terminalDragStartX = 0;
  let terminalDragStartY = 0;
  let terminalIsDragging = false;
  let terminalDragMoved = false;
  let terminalDragJustEnded = false;
  terminalTitlebar.addEventListener("mousedown", (e) => {
    if (window.innerWidth <= 700) return;
    if ((e.target as HTMLElement).closest(".terminal-ctrl-btn")) return;
    terminalIsDragging = true;
    terminalDragMoved = false;
    terminalDragStartX = e.clientX - terminalDragX;
    terminalDragStartY = e.clientY - terminalDragY;
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (!terminalIsDragging) return;
    terminalDragMoved = true;
    terminalDragX = e.clientX - terminalDragStartX;
    terminalDragY = e.clientY - terminalDragStartY;
    windowStack.style.transform = `translate(${terminalDragX}px, ${terminalDragY}px)`;
  });
  window.addEventListener("mouseup", () => {
    if (!terminalIsDragging) return;
    terminalIsDragging = false;
    if (!terminalDragMoved) return;
    // クリックイベント発行のタイミングはブラウザ・入力デバイスによってずれることがあるため、
    // setTimeout(0)ではなく余裕を持たせた時間で自動解除する(実機確認で、遅延0だと
    // 自動操作環境でタイミングがずれてMAILへ誤遷移する事例を確認したための対応)。
    terminalDragJustEnded = true;
    setTimeout(() => {
      terminalDragJustEnded = false;
    }, 300);
  });
  // デスクトップ幅でドラッグした後にモバイル幅までウィンドウが縮められると、
  // transformが残ったままTERMINALウィンドウが画面外にはみ出してしまう(実機確認で発見)。
  // モバイル幅に入った時点で位置をリセットする。
  window.addEventListener("resize", () => {
    if (window.innerWidth > 700) return;
    terminalDragX = 0;
    terminalDragY = 0;
    windowStack.style.transform = "";
  });
  terminalMinimizeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    terminalWindow.classList.toggle("terminal-window--collapsed");
  });
  terminalMaximizeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    windowStack.classList.toggle("window-stack--maximized");
  });
  // 対応中の誤操作防止のため、防御パートはウィンドウの外側タップでは離脱しない(リタイアボタンのみ)。
  // ウィンドウ内側のタップはterminalOverlay同様、操作に戻るためのフォーカスとして扱う。
  defenseOverlay.addEventListener("click", (e) => {
    if (e.target !== defenseOverlay) defenseConsole.focus();
  });
  // 対応の途中でもリタイアしてMAILへ戻れるようにする。ミッションは未完了のまま、後で再挑戦できる。
  defenseRetireBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    defenseConsole.retire();
    showView("mail");
  });
  // トレーニングコンソールも同様に、起動元のTRAINING一覧画面が浮き窓の外に見える形にする。
  trainingOverlay.addEventListener("click", (e) => {
    if (e.target === trainingOverlay) {
      showView("training");
    } else {
      trainingConsole.focus();
    }
  });
  trainingCloseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    showView("training");
  });

  const chat = new ChatView(chatView, chatManager, () => {
    if (gameStarted) saveManager.scheduleSave();
  });

  // CHAT の選択回答の副作用を配線する(汎用フック。会話ごとに choiceId で分岐)。
  chatManager.onChoiceResolved((_channelId, choiceId, key) => {
    applyJackAfterWorkChoice(chatManager, gameState, choiceId, key);
    chat.render();
    if (gameStarted) saveManager.scheduleSave();
  });

  // Ch6・m15-privilege-ii の正式完了で、一度だけ Jack との日常 CHAT を発火する。
  // 正式完了(finalizeMission → notifyCompleted)経由でのみ走り、restoreRunState は
  // notifyCompleted を通らないので復元では再発火しない(関数側でも二重発火をガード)。
  missions.onMissionCompleted((mission) => {
    if (mission.id !== "m15-privilege-ii") return;
    if (maybeTriggerJackAfterWork(chatManager, gameState)) {
      chat.render();
      if (gameStarted) saveManager.scheduleSave();
    }
  });

  const bank = new BankView(bankView, bankManager);
  const news = new NewsView(newsView, newsManager);
  const training = new TrainingView(trainingView, trainingManager, (drillId) => {
    const drill = trainingManager.drills.find((d) => d.id === drillId);
    if (!drill) return;
    showView("training-console");
    trainingConsole.start(drill, () => showView("training"));
  });

  const mail = new MailView(mailView, missions, (missionId) => {
    const mission = missions.missions.find((m) => m.id === missionId);
    if (!mission) return;
    // 受信トレイに出ていないミッションは受注させない(2026-09-06、fixメモ D-2の再発防止)。
    // 現状の唯一の呼び出し元はMailViewのCTA(可視ミッションのみ描画)だが、`accept`済みが
    // `mail`コマンドの「素通しなし」の前提になっているため、入口側でも明示的に弾く。
    if (!missions.isInboxVisible(missionId)) return;
    missions.accept(missionId);

    if (mission.kind === "defense") {
      const isFinalShowdown = mission.id === "final-showdown";

      // CONTRACTOR は AEGIS Final へ進まない(`docs/10` `docs/13`)。G_KEY 完遂で
      // `garethChainStatus === "contractor"` が立っていたら、Final をスキップして
      // そのままエンディング分岐へ(`resolveEnding` が contractor を最優先で拾う)。
      // NOTE: G_KEY ミッション自体と前金演出は Phase 5 の後続 Step。現状 contractor を
      // 立てる導線が無いため、この分岐は当面デッドだが先に配線しておく。
      if (isFinalShowdown && gameState.data.garethChainStatus === "contractor") {
        missions.markCompleted(mission.id);
        showView("mail");
        void playEndingSequence(gameState, thoughts).then((ending) => runEndingEpilogue(ending, endingDeps));
        return;
      }

      showView("defense");
      if (NAV_MISSION_IDS.has(mission.id) && !mission.completed) {
        missionNav.show(mission);
      } else {
        missionNav.hide();
      }
      // 訓練用の防御ミッションはmission.id別にシナリオを出し分ける(2026-07-28、ボス2訓練追加に伴い一般化)。
      // 未定義のidはdefense-drill-1が使ってきた既定(createBoss1Scenario、DefenseConsole.start既定値)のまま。
      // AEGIS Final(final-showdown)は `routeActions` 付きの専用シナリオを使う(Phase 5)。
      const scenarioFactory: (() => DefenseScenario) | undefined = isFinalShowdown
        ? createAegisFinalScenario
        : DEFENSE_SCENARIOS_BY_MISSION_ID[mission.id];
      const isTheGambit = mission.id === "k04-the-gambit";
      // ストーリー防御ミッション(M08 / M12 等)がクリア時に払う報酬(`Mission.reward`)。
      // submit ミッションと違い防御にはターミナル出力が無いため、勝利ログに [BANK] 行を添える
      // (実入金は onFinish の勝利分岐で行う)。final-showdown / k04 は reward を持たない。
      const defenseReward = mission.kind === "defense" ? mission.reward : undefined;
      const winNotice = defenseReward
        ? `[BANK] 報酬 +£${defenseReward.amount.toLocaleString("en-GB")}が振り込まれた。`
        : null;
      defenseConsole.start((won) => {
        // 勝利時の後処理は一度だけ。K04 ショック / エンディング演出は数秒走る間も
        // 「対応成功 / 退出する」オーバーレイが生きているため、二度タップで playShockSequence や
        // playEndingSequence が二重起動しないよう `mission.completed` でガードし、
        // オーバーレイ自体も隠して再タップ経路を断つ(advisor 指摘)。
        if (won && !mission.completed) {
          // 防御戦は immediate 完了。`finalizeMission` が `Mission.reward` / `completionChat` も
          // まとめて処理する(final-showdown / k04 はどちらも持たないので実質 markCompleted 相当)。
          missions.finalizeMission(mission.id, missionFinalizeCtx);
          defenseResult.classList.add("hidden");
          if (isFinalShowdown) {
            // trace / connect でルートが確定していなければ = BLOCK で通常勝利した = NORMAL
            // (知識 ≠ 選択。`trueEvidence` が揃っていても block すれば normal、`docs/09`)。
            if (gameState.data.routeLock === "none") lockRoute(gameState, "block");
            showView("mail");
            void playEndingSequence(gameState, thoughts).then((ending) => runEndingEpilogue(ending, endingDeps));
            return;
          }
          if (isTheGambit) {
            // K04 THE GAMBIT の防御戦を捌ききった直後 = 数時間の時間跳躍(`docs/03`)。
            // ショック演出を流し、完了後に入力支援を independent へ、CONTROL ログを出現させる。
            // `shockOccurred` は物語イベントの記録のみ(v2 `docs/10`、入力方式には直結させない)。
            gameState.data.defenseScenarioProgress.bossesCleared.push("boss1");
            void terminal.playShockSequence(() => {
              gameState.data.shockOccurred = true;
              gameState.data.assistanceMode = "independent";
              // CONTROL(True Endの証拠、`docs/07`)はショックの制御側の記録なので、ここで
              // 初めて自分のマシンに出現させる(それ以前に見えると中央ギミックのリーク)。
              session.baseVfs.writeFile(CONTROL_LOG_PATH, controlSessionLog(gameState.data.playerName));
              applyAssistanceToConsoles();
              showView("mail");
            });
            return;
          }
          // 通常のストーリー防御ミッション(M08 INCIDENT RESPONSE 等)の報酬入金 / クリア CHAT は
          // 上の `finalizeMission` が処理済み。ここでは追加の副作用は無い。
        }
        showView("mail");
      }, scenarioFactory, winNotice);
      return;
    }

    // ミッション内容はMAILで確認できるため、TERMINALには流し込まない
    // (本物のターミナルらしく、開いた時点では何も自動表示しない)。
    // 別ミッションへの切り替え時のみ画面をクリアし、区切りのヘッダーを出す(2026-07-28新設)。
    terminal.startMission(mission);
    showView("terminal");
    if (NAV_MISSION_IDS.has(mission.id) && !mission.completed) {
      missionNav.show(mission);
    } else {
      missionNav.hide();
    }

    // ミッション0限定: 初回のみ、飛ばせる初心者向けチュートリアル(y/n)を提示する。
    if (mission.id === "onboarding" && !mission.tutorialOffered) {
      mission.tutorialOffered = true;
      void terminal.runOnboardingTutorial();
    }
  },
  // report 方式の完了報告メール「送信」= 正式完了(`docs/15`)。技術条件達成〜報告送信の
  // 分離により、報酬 / CHAT / 次ミッション解放 / 完了演出 / onCorrect はここで初めて発火する。
  (missionId) => {
    missions.finalizeMission(missionId, missionFinalizeCtx);
    showView("mail");
  },
  () => gameState.data.playerName,
  // 依頼メールを開いた契機(既読化と同時)。G_KEY はここで前金 £12,000 を1回だけ入金する
  // (`docs/13`。受注前・route lock なし。`mailOpenEffectFired` で冪等 + セーブ対象)。
  (missionId) => {
    const m = missions.missions.find((x) => x.id === missionId);
    if (!m) return;
    // 依頼メールを開いた = 本文に書かれた値を「目にした」ものとして記録する。手打ちを封じた
    // パーツ選択で ssh 接続先・パスワード・submit 解答をタップで選べるようにするため。
    // MAIL 画面で本文を読んだだけでは TERMINAL の scanLine を通らないので、ここでも拾う。
    const answerPool = missions.missions
      .filter((x) => x.submit)
      .flatMap((x) => [x.submit!.answer, ...(x.submit!.decoys ?? [])]);
    for (const line of m.mail.body) {
      recordDiscoveredCredentials(gameState, line);
      recordDiscoveredIps(gameState, line);
      recordDiscoveredAnswers(gameState, line, answerPool);
    }
    if (!m.onMailOpen || m.mailOpenEffectFired) {
      if (gameStarted) saveManager.scheduleSave();
      return;
    }
    m.mailOpenEffectFired = true;
    m.onMailOpen({
      gameState,
      depositToBank: (label, amount) => bankManager.deposit(label, amount),
      sendChat: (channelId, text) => chatManager.addMessage(channelId, text),
    });
    if (gameStarted) saveManager.scheduleSave();
  },
  );

  // --- スマホ: 画面左端からの右スワイプで「戻る」 -----------------------------
  // MAIL/CHAT/BANK/NEWS/TRAINING の背景画面でのみ有効。詳細を開いていれば一覧へ、
  // 一覧なら MAIL(ホーム)へ戻す。TERMINAL/DEFENSE 等の浮き窓表示中は無効
  // (それぞれ独自のドラッグ・退出操作を持つため干渉させない)。
  const appBody = root.querySelector(".app-body") as HTMLElement;
  const SWIPE_EDGE_PX = 40; // この px 以内から始まったスワイプだけを「戻る」候補にする
  const SWIPE_MIN_PX = 64; // 右へこの px 以上動いたら発火
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeTracking = false;
  let swipeJustFired = false;

  function navigateBack(): void {
    if (currentView === "mail") {
      mail.goBack();
    } else if (currentView === "chat") {
      if (!chat.goBack()) showView("mail");
    } else if (currentView === "bank" || currentView === "news" || currentView === "training") {
      showView("mail");
    }
  }

  const swipeEnabled = (): boolean =>
    isNarrowViewport() &&
    currentView !== "terminal" &&
    currentView !== "defense" &&
    currentView !== "training-console";

  appBody.addEventListener(
    "touchstart",
    (e) => {
      if (!swipeEnabled() || e.touches.length !== 1) {
        swipeTracking = false;
        return;
      }
      const t = e.touches[0];
      swipeStartX = t.clientX;
      swipeStartY = t.clientY;
      swipeTracking = swipeStartX <= SWIPE_EDGE_PX;
    },
    { passive: true },
  );
  appBody.addEventListener(
    "touchmove",
    (e) => {
      if (!swipeTracking || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - swipeStartX;
      const dy = t.clientY - swipeStartY;
      // 縦方向が優勢ならスクロール意図とみなして中止する。
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) swipeTracking = false;
    },
    { passive: true },
  );
  appBody.addEventListener(
    "touchend",
    (e) => {
      if (!swipeTracking) return;
      swipeTracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - swipeStartX;
      const dy = t.clientY - swipeStartY;
      if (dx >= SWIPE_MIN_PX && dx > Math.abs(dy) * 1.5) {
        navigateBack();
        // このジェスチャ直後に発火する click(メール行タップ等)を1回だけ無視する。
        swipeJustFired = true;
        setTimeout(() => {
          swipeJustFired = false;
        }, 350);
      }
    },
    { passive: true },
  );
  appBody.addEventListener(
    "click",
    (e) => {
      if (swipeJustFired) {
        swipeJustFired = false;
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true, // capture: 各ビューのハンドラより先に握りつぶす
  );

  // ハンバーガーメニュー: 開閉トグル、メニュー内の項目タップ・メニュー外タップで閉じる。
  function closeAppMenu(): void {
    appMenu.classList.add("hidden");
    appMenuBtn.setAttribute("aria-expanded", "false");
  }
  appMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = appMenu.classList.contains("hidden");
    appMenu.classList.toggle("hidden", !willOpen);
    appMenuBtn.setAttribute("aria-expanded", String(willOpen));
  });
  document.addEventListener("click", (e) => {
    if (!appMenu.classList.contains("hidden") && !appMenu.contains(e.target as Node) && e.target !== appMenuBtn) {
      closeAppMenu();
    }
  });

  tabMail.addEventListener("click", () => {
    showView("mail");
    closeAppMenu();
  });
  tabChat.addEventListener("click", () => {
    showView("chat");
    closeAppMenu();
  });
  tabBank.addEventListener("click", () => {
    showView("bank");
    closeAppMenu();
  });
  tabNews.addEventListener("click", () => {
    showView("news");
    closeAppMenu();
  });
  tabTraining.addEventListener("click", () => {
    showView("training");
    closeAppMenu();
  });
  tabTerminal.addEventListener("click", () => {
    showView("terminal");
    closeAppMenu();
  });

  // ウィンドウ操作ボタンの「閉じる」: アプリ全体をデスクトップへ戻す(minimize/maximizeは
  // 実在のLinuxターミナルの見た目を再現するための装飾で、TERMINALウィンドウの同ボタン同様に機能は持たせない)。
  appCloseBtn.addEventListener("click", () => {
    // スマホ幅ではコンソール自身のタイトルバーを出さないため、ヘッダーの × が起動元の画面へ戻る。
    if (isNarrowViewport() && currentView === "terminal") return showView("mail");
    if (isNarrowViewport() && currentView === "training-console") return showView("training");
    defenseConsole.stop();
    root.classList.add("hidden");
    desktop.show();
  });

  setViewportMetrics();
  window.addEventListener("resize", setViewportMetrics);
  window.visualViewport?.addEventListener("resize", setViewportMetrics);
  window.visualViewport?.addEventListener("scroll", setViewportMetrics);

  terminal.start();
  showView("mail");

  const desktop = new DesktopView(
    {
      desktopViewEl: document.getElementById("desktop-view") as HTMLElement,
      bootEl: document.getElementById("desktop-boot") as HTMLElement,
      bootLinesEl: document.getElementById("desktop-boot-lines") as HTMLElement,
      mailIconEl: document.getElementById("desktop-mail-icon") as HTMLButtonElement,
      chatIconEl: document.getElementById("desktop-chat-icon") as HTMLButtonElement,
      bankIconEl: document.getElementById("desktop-bank-icon") as HTMLButtonElement,
      newsIconEl: document.getElementById("desktop-news-icon") as HTMLButtonElement,
      trainingIconEl: document.getElementById("desktop-training-icon") as HTMLButtonElement,
      clockEl: document.getElementById("desktop-clock") as HTMLElement,
    },
    {
      onOpenMail: () => {
        desktop.hide();
        root.classList.remove("hidden");
        showView("mail");
      },
      onOpenChat: () => {
        desktop.hide();
        root.classList.remove("hidden");
        showView("chat");
      },
      onOpenBank: () => {
        desktop.hide();
        root.classList.remove("hidden");
        showView("bank");
      },
      onOpenNews: () => {
        desktop.hide();
        root.classList.remove("hidden");
        showView("news");
      },
      onOpenTraining: () => {
        desktop.hide();
        root.classList.remove("hidden");
        showView("training");
      },
    },
  );

  const bgm = new BgmEngine();
  const titleBgm = document.getElementById("title-bgm") as HTMLAudioElement | null;
  const bgmToggle = document.getElementById("bgm-toggle") as HTMLButtonElement | null;
  if (bgmToggle) {
    bgmToggle.addEventListener("click", () => {
      const muted = bgm.toggleMute();
      bgmToggle.textContent = muted ? "\u{1F507}" : "\u{1F50A}";
      bgmToggle.setAttribute("aria-label", muted ? "BGMを再生する" : "BGMを停止する");
    });
  }

  // タブを閉じる / バックグラウンドに回す直前に、デバウンス待ちのセーブを取りこぼさず書き込む。
  window.addEventListener("beforeunload", () => {
    if (gameStarted) saveManager.flush();
  });
  document.addEventListener("visibilitychange", () => {
    if (gameStarted && document.visibilityState === "hidden") saveManager.flush();
  });

  setupTitleScreen({
    hasSave: saveManager.hasSave(),
    onStart: (mode, playerName) => {
      let restored = false;
      if (mode === "continue") {
        restored = saveManager.load();
      }
      if (!restored) {
        // NEW GAME、または CONTINUE のロードに失敗 → まっさらから始める。
        saveManager.clearSave();
        gameState.data.playerName = playerName;
        // 過去に完走した周がある場合、RESIDUAL(前 Subject の残骸)に周回数と直近の帰結を
        // 1行だけ足す(`docs/06`。「前周のあなた」とは書かない)。周回が無ければ何もしない。
        const pastEndings = saveManager.loadMeta().data.completedRuns.map((r) => r.ending);
        if (pastEndings.length > 0) {
          session.baseVfs.replaceState(createInitialFileSystem({ pastEndings }).toJSON());
        }
        // Jack との朝の会話を最初の会話シーケンスとして開始する(CHAT を開くと最初の1通、
        // 会話欄タップで1拍ずつ)。CONTINUE では save から復元されるのでここは通らない。
        chatManager.startSequence("jack", JACK_OPENING);
      }
      gameStarted = true;
      // 復元 / 初期化した `assistanceMode` を各コンソールへ反映する。CONTINUE で K04 以降の
      // セーブ(independent)から再開したときにモード切替バーが残らないようにし、あわせて
      // 「PC で typed を使っていた状態からスマホで CONTINUE」しても各コンソールが安全に
      // parts へ落ちるようにする(`ConsoleBase.applyAssistanceMode` が狭い画面を見て判断する)。
      applyAssistanceToConsoles();
      // 復元 / 初期化した状態を全ビューへ反映してからデスクトップ起動シーケンスへ。
      showView("mail");
      void desktop.bootAndShow(gameState.data.playerName || undefined);
      // 以後いつでもミュート切替できるようボタンを見せる。
      bgmToggle?.classList.remove("hidden");
      // 開始直後にいちど保存しておく(NEW GAME は空セーブ、CONTINUE は現状の再書き込み)。
      saveManager.scheduleSave();
    },
    bgm,
    titleBgm,
    onTestModeActivated: () => {
      missions.testModeUnlockAll = true;
      // 本編では初回接触まで隠れている Nadia / Owen も、テストモードでは一覧に出す
      // (本編挙動とは分離。トーン調整パス 2026-09-07)。
      chatManager.revealAllChannels();
      // teston 時だけ、ルート分岐の状態をブラウザのコンソールから操作できるようにする
      // (AEGIS Final の trace / probe / stage / connect とエンディング分岐のプレイテスト用。
      //  本編プレイには一切露出しない。`window.__routeDebug` に置く)。
      (window as unknown as Record<string, unknown>).__routeDebug = {
        gameState,
        fillTrueEvidence() {
          gameState.data.trueEvidence = { residual: true, control: true, bridge: true, window: true };
        },
        fillSuccessorTrace() {
          gameState.data.successorTrace = {
            fingerprint: true,
            infrastructure: true,
            timingPattern: true,
            liveTraceResolved: false,
          };
        },
      };
    },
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
