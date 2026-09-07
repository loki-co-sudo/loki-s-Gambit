import { CHAPTER1_MISSIONS } from "./chapter1";
import { CHAPTER2_MISSIONS } from "./chapter2";
import { CHAPTER3_MISSIONS } from "./chapter3";
import { CHAPTER4_MISSIONS } from "./chapter4";
import { CHAPTER5_MISSIONS } from "./chapter5";
import { CHAPTER6_MISSIONS } from "./chapter6";
import { CHAPTER7_MISSIONS } from "./chapter7";
import { FLAVOR_MAILS } from "./flavorMails";
import { PLACEHOLDER_MISSIONS } from "./placeholderMissions";
import { GameState } from "../state/gameState";

export interface MissionMail {
  fromName: string;
  from: string;
  subject: string;
  preview: string;
  timestamp: string;
  body: string[];
  /** 受信トレイの並び順(降順、大きいほど上に来る)。表示用の`timestamp`文字列とは独立に管理する
   *  (将来、真の時系列とプレイヤーへの提示順をズラす演出を入れても、ソート実装側は変更不要にするため)。 */
  displayOrder: number;
}

/** `submit <answer>` で解答するミッションの、正誤判定と演出の設定。 */
export interface MissionSubmitConfig {
  /** 正解として扱う値(完全一致)。 */
  answer: string;
  /** パーツ選択モードのsubmitスロットに、正解と一緒に並べる「誤答の選択肢」(2026-07-31新設、
   *  ユーザー要望: submitを自由入力ではなく選択式にする)。既存のVFS・メール本文・コマンド出力の
   *  中に実在する値から選ぶ(新規に捏造しない)。answerと同じく、画面に一度でも表示されるまでは
   *  選択肢として出ない(`discoveredAnswers`、大小文字区別なし)。 */
  decoys?: string[];
  /** 正解時にミッション管理側が表示する短い確認メッセージ。 */
  successMessage: string;
  /** 正解時に追加で表示する装飾的な完了ログ。空配列なら表示しない。 */
  successBanner: string[];
  /** 不正解時に表示するメッセージ(提出した値を受け取って組み立てる)。 */
  incorrectMessage: (submittedFlag: string) => string;
  /** 正解時の報酬(£、ポンド)。0なら振込なし。 */
  reward: number;
  rewardLabel: string;
  /** 正解時にCHATへ届けるメッセージ(省略可)。 */
  successChat?: { channelId: string; text: string };
  /** 正解時に、`successChat` とは別のチャンネルへもう1通届けるメッセージ(省略可、2026-09-06新設)。
   *  依頼者(`successChat`)とは別の人物が同じクリアに反応する場合に使う。`finalizeMission` が
   *  `successChat` の直後に送る(2026-09-07 の完了報告方式で他の CHAT 副作用とともに funnel へ集約)。
   *  `restoreRunState` は `finalizeMission` を通らない直接代入なので、復元では再生されない = restore-safe。 */
  successChatExtra?: { channelId: string; text: string };
  /** 正解時に、CHAT を「間」を効かせて1拍ずつ届ける会話シーケンス(省略可、2026-09-07新設)。
   *  `successChat` / `successChatExtra` の代わりに、そのチャンネルへ `npcLines` を上から順に、
   *  画面タップで進む step として出す(`finalizeMission` が `startChatSequence` 経由で起動。
   *  未対応の呼び出し元では全行をまとめて `sendChat` するフォールバック)。文面は分割するだけで
   *  変えない。重要会話だけで使う。 */
  successChatSequence?: { channelId: string; npcLines: string[] };
  /** 不正解時にCHATへ届けるメッセージ(省略可、提出した値を受け取って組み立てる)。 */
  incorrectChat?: (submittedFlag: string) => { channelId: string; text: string };
  /** 正解時にGameStateへ副作用を適用する汎用フック(2026-07-28新設)。個別の単発フラグでは
   *  表現しきれない副作用(Gareth chain の進行度更新など)をミッションごとに任意で指定できる。
   *  CommandContext全体ではなくGameStateだけを渡すのは、missionManager.tsが
   *  shell/context.tsを import すると循環参照になるため(context.ts側がMissionManagerを import 済み)。
   *  (Phase 5 Step 2+3: ショック/ボス戦の起動は submit フラグ経由をやめ、K04/M08/M12 の
   *   防御ミッション(kind: "defense")のクリアに紐づけた。旧 triggersShock / triggersBoss2 /
   *   triggersBoss3 は撤去。)
   *  2026-09-07: `onCorrect` を含む正式完了の副作用は、report 方式では submit 成功時ではなく
   *   完了報告メールの送信時(`finalizeMission`)に発火する。 */
  onCorrect?: (gameState: GameState | undefined) => void;
  /** report 方式で、技術条件を満たした瞬間に TERMINAL へ出す短い業務メッセージ(2026-09-07新設)。
   *  「正解発表」ではなく「調査結果を記録した」という業務トーン。省略時は汎用の既定文を使う。
   *  正式な受理メッセージは `successMessage`(immediate 方式でのみ表示)。 */
  evidenceMessage?: string;
}

export interface Mission {
  id: string;
  title: string;
  briefing: string[];
  mail: MissionMail;
  accepted: boolean;
  completed: boolean;
  /** メール詳細を開いたかどうか(既読)。ミッション受注(accepted)とは別の契機。 */
  read: boolean;
  /** 撤収済み = 受信トレイに出さない(2026-09-07新設)。Gareth 逮捕(`arrest_pending` → `arrested`、
   *  `docs/13`)で、未受注のまま残っていた Gareth gig を OFFLINE 化するのに使う。
   *  受注済み / 完了済みのミッションには立てない。 */
  retired?: boolean;
  /** 省略時は既存の攻撃/ログ解析ミッション(TERMINAL)。"defense"は防御コンソールを起動する。
   *  "info"は受注・完了の概念を持たない読み物メール(2026-07-28新設、flavor mail)。
   *  MAIL上では「▶ ミッション開始」を出さず、既読/未読の切り替えのみで完結する。 */
  kind?: "attack" | "defense" | "info";
  /** true の場合、バイト連鎖ミッション(裏バイト)としてMAIL上で見た目・文脈を区別する
   *  (2026-07-28新設、design memo「バイト連鎖ミッションの段階設計」参照)。メインの社内
   *  セキュリティ / Nadia の依頼とは独立したチェーンで、受注しなければ降りられる
   *  (＝off-ramp。「受けない」がそのまま既存のacceptedフローで表現できるため、専用の
   *  「辞退」導線は設けていない)。 */
  isGig?: boolean;
  /** `submit`コマンドで完了させるミッションの設定。省略時はsubmitでは完了しない(防御・sudo等別経路で完了するミッション)。 */
  submit?: MissionSubmitConfig;
  /** 初心者向けチュートリアル(y/n選択式)をすでに提示したかどうか。ミッション0限定で使用。 */
  tutorialOffered?: boolean;
  /** このIDのミッションが完了するまで、受信トレイにメールを表示しない(2026-07-27新設のゲーティング)。
   *  未指定なら常時表示(ミッション0等、前提を持たないもの)。 */
  requiresMissionId?: string;
  /** `requiresMissionId` に加えて完了が必要な2本目の前提(2026-09-07新設、G_KEY 用)。
   *  `requiresMissionId` が単数のため、「本編スパイン上の時期(例: c04-temp-alliance 完了 = Ch7)」と
   *  「特定の分岐を最後まで進めた(例: g04-foothold 完了 = Gareth chain を G04 まで)」の
   *  両方でゲートしたいミッションだけが使う。両方が完了して初めて受信トレイに出る。 */
  requiresAlsoMissionId?: string;
  /** submit以外の経路(sudo成功・防御コンソールクリア等)で完了するミッションの報酬(£)。
   *  submitで完了するミッションは`submit.reward`/`submit.rewardLabel`を使う(両方は持たない)。
   *  金額とラベルを1オブジェクトにして「片方だけ設定」を型で防ぐ。
   *  入金はコマンド層(呼び出し元)が`completeRootEscalation`等の戻り値を見て行う。 */
  reward?: { amount: number; label: string };
  /** 完了時にMission Clear演出・次ミッション受信ポップを出さない(2026-07-28新設、ユーザー要望4/6対応)。
   *  完了直後に別の専属演出が控えているミッション(K04 THE GAMBIT = 直後にショック演出、
   *  final-showdown = 直後にエンディング分岐演出)に付与する。専属演出と3秒オーバーレイが
   *  重なって画面が混雑するのを避けるため(advisor指摘: 3秒オーバーレイはこれらの演出と共存できない)。 */
  skipCompletionFx?: boolean;
  /** ミッション開始時、TERMINAL にタイトルだけでなく briefing 各行も出力する
   *  (2026-09-06新設、Phase 5 Step 2+3)。通常のミッションは「開いた時点では何も自動表示しない」
   *  方針だが、仮ミッションは submit の解答("done")が画面に一度も表示されないと、ショック後の
   *  independent モード(コマンドビルダー)で解答候補に出せず先へ進めなくなる。briefing 文言に
   *  `submit done` を含めてあるので、開始時に出力することで `discoveredAnswers` に載せる。 */
  revealBriefingInTerminal?: boolean;
  /** 完了時に Insight Notification(`docs/08` P5)を1行だけ出す(2026-09-06新設、Phase 5 Step 5 unit 2b)。
   *  MAIL/CHAT の新着トーストと同じビジュアルで一瞬表示するだけの主人公の内的な一言。
   *  MONOLOGUE/THOUGHT のラベルは付けず、二人称の指示文にもしない(表層は初心者の独りごと、
   *  True では別人格のログ行として再読される、という docs/12 の建て付けを壊さないため)。
   *  発火は main.ts の2本目の onMissionCompleted リスナー(skipCompletionFx と独立)。 */
  insightOnComplete?: string;
  /** Mission Clear オーバーレイのラベル(2026-09-07新設、トーン調整パス)。省略時は kind と id から
   *  既定を決める(main.ts の `missionClearLabelFor`): defense → "CONTAINED"、C スロット(id が
   *  `c0N-` で始まる) → "CASE CLOSED"、それ以外 → "REPORT ACCEPTED"。アーケード的な
   *  「MISSION CLEAR」を各ミッションの文脈に沿う業務語へ置き換えるためのもの。 */
  clearLabel?: string;
  /** kind: "defense" のミッションをクリアしたとき CHAT へ届ける1通(2026-09-06新設、Phase 5 Step 5 unit 4)。
   *  submit ミッションの `submit.successChat` にあたるもの。防御ミッションは submit を持たないため
   *  Mission 直下に置き、main.ts の防御コンソール onFinish(勝利)から `reward` と一緒に発火する。 */
  completionChat?: { channelId: string; text: string };
  /** MAIL の依頼メール本文を**初めて開いた瞬間**の副作用(2026-09-07新設、G_KEY 用。
   *  当初は受注時=`onAccept`だったが、`docs/13` の「G_KEY のメールを開いた時点で前金が入る。
   *  まだ受注はしていない」に合わせて mail-open へ移した)。前金を BANK へ入金するような、
   *  メールの到着そのものに意味がある稀なミッションだけが使う。main.ts の mail-open ハンドラが
   *  `mailOpenEffectFired` を見て1回だけ呼ぶ。**前金入金だけでは route lock しない**
   *  (CONTRACTOR lock は `submit.onCorrect` = 完了報告の送信時のみ)。 */
  onMailOpen?: (ctx: MissionMailOpenContext) => void;
  /** `onMailOpen` を発火済みか(冪等ガード。main.ts が立てる。`MissionRunState` でセーブ対象)。 */
  mailOpenEffectFired?: boolean;
  /** 完了方式(2026-09-07新設、`docs/15`)。
   *  - "report"(通常案件): 技術条件を満たしても即 `completed` にせず `reportReady` を立てる。
   *    プレイヤーが MAIL から固定文面の完了報告メールを「送信」した時点で `finalizeMission` が
   *    走り、報酬 / CHAT / 次ミッション解放 / 完了演出 / `onCorrect` がまとめて発火する。
   *  - "immediate"(防御戦・K04・AEGIS Final・特殊演出直結): 技術条件達成で即正式完了(従来どおり)。
   *  未指定は "immediate"。`kind: "defense"` は指定に関わらず常に immediate 扱い。 */
  completionMode?: "report" | "immediate";
  /** report 方式で、技術条件は満たしたが完了報告メールを未送信の状態(2026-09-07新設)。
   *  この間は completed=false のまま。報酬 / CHAT / 次ミッション解放 / 完了演出は出さない。
   *  セーブ対象(`MissionRunState`)。 */
  reportReady?: boolean;
  /** report 方式の完了報告メールの固定文面(2026-09-07新設)。プレイヤーは内容を確認して
   *  「送信」するだけ(自由作文はさせない)。`body` 内の `{name}` は送信時にプレイヤーの
   *  識別名(空なら中立の既定)へ置換される。 */
  completionReport?: {
    toName: string;
    to: string;
    subject: string;
    body: string[];
  };
}

/** `finalizeMission` / `markObjectiveSatisfied` に渡す最小限のコンテキスト(2026-09-07新設)。
 *  BankManager / ChatManager の型を直接 import すると循環しやすいため関数で受け取る。 */
export interface MissionFinalizeContext {
  gameState: GameState | undefined;
  depositToBank: (label: string, amount: number) => void;
  sendChat: (channelId: string, text: string) => void;
  /** 会話シーケンス(`submit.successChatSequence`)の起動口。未指定なら全行を `sendChat` で流す。 */
  startChatSequence?: (channelId: string, id: string, npcLines: string[]) => void;
}

/** ミッションの実効的な完了方式。`kind: "defense"` は常に immediate。 */
export function missionCompletionMode(mission: Mission): "report" | "immediate" {
  if (mission.kind === "defense") return "immediate";
  return mission.completionMode ?? "immediate";
}

/**
 * 通常案件(submit を持つ非防御・非 info ミッション)を既定で report 方式にする(2026-09-07、`docs/15`)。
 * 個別に `completionMode: "immediate"` を明示したものはそのまま。配列は破壊的に書き換えて返す
 * (呼び出し側はどのみち `{ ...m }` のコピー済み配列を渡すため副作用は閉じている)。
 */
function normalizeCompletionMode(missions: Mission[]): Mission[] {
  for (const m of missions) {
    if (m.submit && m.kind !== "defense" && m.kind !== "info" && !m.completionMode) {
      m.completionMode = "report";
    }
  }
  return missions;
}

/**
 * 完了報告メールの内容を組み立てる(2026-09-07、`docs/15`)。プレイヤーは自由作文しない。
 * `mission.completionReport` があればそれを使い、無ければ依頼メールと submit の finding から
 * 最低限の固定文面を合成する(宛先は必ず実際の依頼者、件名は元メールへの返信)。
 * `body` 内の `{name}` はプレイヤーの識別名(空なら中立の "外部協力者")へ置換する。
 */
export function buildCompletionReport(
  mission: Mission,
  playerName: string,
): { toName: string; to: string; subject: string; body: string[] } {
  const name = playerName.trim() || "外部協力者";
  const subst = (s: string) => s.replace(/\{name\}/g, name);
  const preset = mission.completionReport;
  if (preset) {
    return {
      toName: preset.toName,
      to: preset.to,
      subject: preset.subject,
      body: preset.body.map(subst),
    };
  }
  const finding = (mission.submit?.successBanner ?? [])
    .find((l) => /^\s*finding\s*:/i.test(l))
    ?.replace(/^\s*finding\s*:\s*/i, "")
    .trim();
  return {
    toName: mission.mail.fromName,
    to: mission.mail.from,
    subject: `Re: ${mission.mail.subject}`,
    body: [
      "確認結果を報告します。",
      "",
      finding && finding.length > 0 ? finding : "調査を完了しました。詳細は別途共有します。",
      "",
      "対応が必要な場合は指示をお願いします。",
      `- ${name}`,
    ],
  };
}

/** `Mission.onMailOpen` に渡す最小限のコンテキスト(2026-09-07新設)。
 *  BankManager / ChatManager の型を missionManager が直接 import すると循環しやすいため、
 *  必要な操作だけを関数として受け取る。 */
export interface MissionMailOpenContext {
  gameState: GameState | undefined;
  depositToBank: (label: string, amount: number) => void;
  sendChat: (channelId: string, text: string) => void;
}

export type MissionPrintFn = (line: string) => void;

export type SubmitStatus = "correct" | "incorrect" | "no-active-mission";

export interface SubmitResult {
  status: SubmitStatus;
  mission?: Mission;
}

/** ミッション完了時のリスナー(2026-07-28新設、ユーザー要望4/6対応)。
 *  submit()/completeRootEscalation()/markCompleted()の3経路すべてから呼ばれる、
 *  Mission Clear演出・次ミッション受信ポップ用の共通フック。 */
export type MissionCompletionListener = (mission: Mission) => void;

export class MissionManager {
  private readonly completionListeners: MissionCompletionListener[] = [];

  /** テストモード(隠しコマンド`teston`)。trueの間は受信トレイのゲーティングを素通りし、
   *  全ミッションを表示可能扱いにする(2026-07-29新設、ユーザー要望)。MailView・TERMINALの
   *  `missions`コマンドの双方がこのフラグ経由で挙動を揃える。 */
  testModeUnlockAll = false;

  /** ミッション完了時に呼ばれるリスナーを登録する。 */
  onMissionCompleted(listener: MissionCompletionListener): void {
    this.completionListeners.push(listener);
  }

  /**
   * 受信トレイのゲーティング判定(2026-09-06新設)。`requiresMissionId`の前提ミッションが
   * 未完了なら「まだプレイヤーの目に触れていない」ものとしてfalseを返す。
   * MailView(受信トレイの表示)とTERMINALの`missions`/`mail`コマンドが同じ判定を共有し、
   * 「MAILは1通ずつ見せるのにTERMINALで`missions`と打つと全部見える」というズレ
   * (fixメモ D-2)を防ぐための単一の判定元。
   */
  isInboxVisible(missionId: string): boolean {
    const mission = this.missions.find((m) => m.id === missionId);
    if (!mission) return false;
    if (mission.retired) return false; // Gareth 逮捕で撤収した gig(teston でも出さない)
    if (this.testModeUnlockAll) return true;
    const done = (id: string | undefined): boolean =>
      id === undefined || (this.missions.find((m) => m.id === id)?.completed ?? false);
    return done(mission.requiresMissionId) && done(mission.requiresAlsoMissionId);
  }

  /** Gareth 逮捕時に、未受注・未完了のまま残っている gig を撤収する(`docs/13`)。撤収した件数を返す。 */
  retireUnstartedGigs(): number {
    let n = 0;
    for (const m of this.missions) {
      if (m.isGig && !m.accepted && !m.completed && !m.retired) {
        m.retired = true;
        n += 1;
      }
    }
    return n;
  }

  /** 受注可能な状態で放置されている Gareth gig の id 一覧。 */
  private pendingGigIds(): string[] {
    return this.missions
      .filter((m) => m.isGig && !m.accepted && !m.completed && !m.retired && this.isInboxVisible(m.id))
      .map((m) => m.id);
  }

  /** 受注可能な状態で放置されている Gareth gig があるか(スパイン checkpoint での skip 判定用)。 */
  hasPendingGig(): boolean {
    return this.pendingGigIds().length > 0;
  }

  /**
   * 直近の正式完了(`finalizeMission` / `markCompleted`)の *直前* から受注可能だった gig が、
   * いまも放置されたままか。スパイン checkpoint での skip 判定はこちらを使う。
   * 「その checkpoint の完了によって初めて可視化された gig」(例: C04 完了で出現する G_KEY)は、
   * その完了時点では放置扱いにしない(`docs/13` / `docs/15` §9、2026-09-07)。
   */
  hadPendingGigBeforeLastCompletion(): boolean {
    return this.pendingGigIds().some((id) => this.lastCheckpointPendingGigIds.has(id));
  }

  /** `finalizeMission` / `markCompleted` が完了フラグを立てる直前に撮る、受注可能 gig のスナップショット。 */
  private lastCheckpointPendingGigIds = new Set<string>();

  private notifyCompleted(mission: Mission): void {
    for (const listener of this.completionListeners) listener(mission);
  }

  readonly missions: Mission[] = normalizeCompletionMode([
    {
      id: "onboarding",
      title: "ミッション0: 初仕事 — 顧客サイトの公開前チェック",
      briefing: [
        "顧客の公開前サーバー(10.0.2.50)にSSH接続せよ。",
        "ssh user@10.0.2.50 (パスワードは `mail` コマンドで依頼メールの本文を確認せよ)。",
        "調査だけ。設定の変更はしないこと。",
        "ls / cd / cat でサーバー内を確認し、気になる設定を見つけたら `submit <値>` で報告せよ。",
      ],
      mail: {
        fromName: "Maya Whitmore",
        from: "maya.whitmore@argus-sec.example",
        subject: "初回のお願い — 顧客サイトの公開前チェック",
        preview: "小さな案件です。公開前のサーバーを1台、設定まわりだけ見てもらえますか。",
        timestamp: "07/10 09:00",
        displayOrder: 10,
        body: [
          "お疲れ様です。ARGUS の Maya です。",
          "",
          "さっそくで恐縮ですが、軽めの案件をお願いします。",
          "顧客が近く公開予定のネット販売サイトのサーバーです。中身は",
          "テストデータだけなので、壊しても実害はありません。",
          "",
          "接続情報(顧客から預かっている調査用アカウントです):",
          "  ssh user@10.0.2.50",
          "  パスワード: MindTheGap1",
          "",
          "調査だけ。変更操作はしないでください。",
          "設定ファイルを一通り見て、気になる箇所があれば `submit <値>` で",
          "報告してください。丁寧にやってもらえれば大丈夫です。",
          "",
          "- Maya",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      tutorialOffered: false,
      // ゲーム内で初めて出す Insight Notification(`docs/08` P5)。初仕事を終えた主人公の
      // 表層は駆け出しの、ごく普通の達成感の独りごと。True では淡々としたログ行として
      // 再読される(初見で AI 的に見えないことを優先。トーン調整パス 2026-09-07)。
      insightOnComplete: "……終わった。思ったよりちゃんとできたな。",
      submit: {
        answer: "letmein123",
        decoys: ["MindTheGap1", "admin", "harbourside-goods"],
        successMessage: "報告を受理。初期設定のままの管理者パスワードを確認。",
        successBanner: [
          "finding : 管理者パスワードが初期設定のまま (letmein123)",
          "status  : accepted",
        ],
        incorrectMessage: () => "不正解: config フォルダの中身をもう一度確認せよ。",
        reward: 20,
        rewardLabel: "ミッション0報酬(初回調査)",
        successChat: {
          channelId: "maya",
          text: "確認しました。初期パスワードのまま、ですね。よくある見落としですが、公開前に見つかって良かったです。お疲れ様でした。",
        },
      },
    },
    {
      // コマンドライン操作の基礎(pwd/ls/cdでの探索、grep -rでの横断検索)を学ぶ探索系
      // チュートリアル(2026-07-28新設、ユーザー要望)。ログ解析(ミッション1)がいきなり
      // 「解析」から入るため、その前段としてディレクトリ探索そのものを練習させる狙い。
      // 番号を割り込ませると既存の「ミッション1=ログ解析」等の呼称と食い違うため、
      // 番号は振らず「ミッション0.5」として扱う(Maya の同じ顧客からの追加依頼という体裁)。
      id: "oliver-archive-hunt",
      title: "ミッション0.5: 旧バックアップサーバーの棚卸し",
      briefing: [
        "同じ顧客の旧バックアップサーバー(10.0.2.60)にSSH接続せよ。",
        "ssh user@10.0.2.60 (パスワードは `mail` コマンドで依頼メールの本文を確認せよ)。",
        "archive/ 以下を pwd / ls / cd で探索し、引き継ぎメモを cat で読め。",
        "メモの手がかりをもとに `grep -r <キーワード> <フォルダ>` で本物の設定ファイルを見つけ、cat で中身を確認せよ。",
        "見つけた値を `submit <値>` で報告せよ。",
      ],
      mail: {
        fromName: "Maya Whitmore",
        from: "maya.whitmore@argus-sec.example",
        subject: "続けてもう一件 — 旧サーバーの棚卸し",
        preview: "さっきの顧客から追加で。退職者が残した旧バックアップサーバーの中を整理したいそうです。",
        timestamp: "07/11 19:20",
        displayOrder: 11,
        body: [
          "先ほどはありがとうございました。",
          "",
          "同じ顧客から続けて相談が来ています。退職した担当者が、複数のPCの",
          "バックアップを1台のサーバーにまとめて放り込んでいて、どこに何が",
          "あるのか誰も把握していない状態だそうです。",
          "",
          "接続情報:",
          "  ssh user@10.0.2.60",
          "  パスワード: OldBoxes2021",
          "",
          "この手の「謎の古いサーバー」は前職でさんざん見てきました。まず",
          "archive/ の中を掘って、引き継ぎに関するメモを探してください。そこに",
          "本物の設定ファイルの所在の手がかりがあるはずです。見つけた値を",
          "`submit <値>` で報告してください。",
          "",
          "- Maya",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "onboarding",
      submit: {
        answer: "legacy-admin-2021",
        decoys: ["OldBoxes2021"],
        successMessage: "報告を受理。引き継ぎメモにあった設定値を確認。",
        successBanner: [
          "finding : /srv/backups/2021/config/settings.txt (legacy-admin-2021)",
          "status  : accepted",
        ],
        incorrectMessage: () => "不正解: grep -r でもう一度確認せよ。",
        reward: 30,
        rewardLabel: "ミッション0.5報酬(旧サーバー調査)",
      },
    },
    {
      id: "log-analysis",
      title: "ミッション1: 不正アクセスの調査",
      briefing: [
        "/var/log/auth.log を解析し、不正アクセス元のIPを特定せよ。",
        "IPを特定したら `submit <IP>` で報告せよ。",
      ],
      mail: {
        fromName: "Maya Whitmore",
        from: "maya.whitmore@argus-sec.example",
        subject: "至急: 不正アクセスの調査",
        preview: "別の顧客のWebサーバーに侵入の形跡があります。auth.log の解析をお願いします。",
        timestamp: "07/12 08:41",
        displayOrder: 13,
        body: [
          "お疲れ様です。Maya です。",
          "",
          "少し急ぎの案件です。別の顧客の監視対象Webサーバーで、昨夜、",
          "不審なログイン試行が複数記録されました。誰かが認証を突破して",
          "内部に入った可能性があります。",
          "",
          "端末から /var/log/auth.log を解析して、侵入元のIPアドレスを",
          "特定してください。分かり次第 submit で報告をお願いします。",
          "",
          "- Maya",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // チュートリアル系ミッション(onboarding→oliver-archive-hunt→defense-tutorial)を
      // 1つずつ順番に見せた後に本編を始めさせるため、直接の前提をdefense-tutorialにした
      // (2026-07-28変更、ユーザー指摘「ゲーム開始時に複数のメールが同時に見えて紛らわしい」
      // への対応)。defense-drill-1(時間制限あり・負けうる)はこのチェーンには含めない
      // (advisor指摘: 負けうるミッションを本編の前提にすると詰む経路ができる)。
      requiresMissionId: "defense-tutorial",
      submit: {
        answer: "192.168.1.100",
        decoys: ["203.0.113.55"],
        successMessage: "報告を受理。不正アクセス元の IP を特定。",
        successBanner: [
          "finding : 192.168.1.100 — auth.log の Failed password 行と一致",
          "status  : accepted",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} は侵入経路のIPと一致しない。auth.log を再確認せよ。`,
        reward: 300,
        rewardLabel: "ミッション1報酬(不正アクセスの調査)",
        // Tier0の示唆(design memo「二面性の示唆タイミング・強度」参照、2026-07-28追加): 100%言い逃れ
        // 可能な雑談レベルの一言。ミステリー要素はゼロで、後で読み返すと意味深、という仕込み
        //(Character Bible 2.6「初仕事って聞いてたんだけど。本当に?」に対応)。
        successChat: {
          channelId: "maya",
          text: "IP、確認しました。ありがとうございます。……初仕事って聞いていたんですが、この速さはちょっと意外でした。前にも似たような調査を?",
        },
        incorrectChat: (flag) => ({
          channelId: "maya",
          text: `さきほど送ってもらったIP(${flag})は、侵入経路とは一致しません。auth.log をもう一度見てもらえますか。外れを先に共有すると、こちらの整理も混乱するので。`,
        }),
      },
    },
    // Chapter 1 ROOKIE の M02 OPEN PORT / M03 FIRST REPORT(依頼者 Maya)。
    // Phase 5 Step 5 unit 1 で仮ミッションから差し替えた。詳細は `chapter1.ts` 参照。
    // モジュール定数を直接広げると accepted/completed の可変フラグが MissionManager
    // インスタンス間で共有されてしまうため、浅いコピーを取る(NEW GAME・テストの独立性)。
    ...CHAPTER1_MISSIONS.map((m) => ({ ...m })),
    // Chapter 2 SIDE JOBS の M04 EXPOSED REPOSITORY(依頼者 Maya)。
    // Phase 5 Step 5 unit 3 で仮ミッションから差し替えた。詳細は `chapter2.ts` 参照。
    ...CHAPTER2_MISSIONS.map((m) => ({ ...m })),
    // Chapter 3 SHADOW: M08 INCIDENT RESPONSE(kind: "defense"、Phase 5 Step 5 unit 4)、
    // M09 SHADOW CONTACT / C01 NADIA(`shadow-contact`、依頼者 Nadia Clarke、unit 5)、
    // K02 LOKI(`k02-loki`、ロキの長期活動を確定 + Nadia 疑惑の種、unit 6)。詳細は `chapter3.ts`。
    ...CHAPTER3_MISSIONS.map((m) => ({ ...m })),
    // Chapter 4 HUNTER: M10 MALWARE TRACE(`m10-malware-trace`、unit 7。Successor 必須Trace の
    // Fingerprint 観測点を初配置)、C02 OWEN SHAW(`c02-owen-shaw`、unit 8。Owen Shaw 初登場、
    // 報酬なしの会話ミッション)、M11 CAT AND MOUSE(`m11-cat-and-mouse`、unit 9。Successor 必須Trace の
    // Infrastructure 観測点、submit greyferry)、K03 OLD HABITS(`k03-old-habits`、unit 10。依頼者 Owen、
    // Timing Pattern 観測点、submit nightjar、報酬なし)。詳細は `chapter4.ts`。
    ...CHAPTER4_MISSIONS.map((m) => ({ ...m })),
    // Chapter 5 GAMBIT: M12 DEFENSE(`m12-defense`、kind: "defense"、unit 11)、
    // M13 CORRELATION(`m13-correlation`、unit 12。新規ホスト corpsec-fusion、submit TA-0019。
    // 3指標の相関 = K04 の餌。successorTrace 非依存)。詳細は `chapter5.ts`。
    ...CHAPTER5_MISSIONS.map((m) => ({ ...m })),
    // Chapter 6 INDEPENDENT: M14 WEB INCIDENT(`m14-web-incident`、新規ホスト argus-webhost
    // 10.0.2.47、submit thumb.php)、M15 PRIVILEGE II(`m15-privilege-ii`、新規ホスト
    // argus-hardening 10.0.2.48、SUID 攻撃面、submit /usr/local/bin/logwrap)、
    // M16 FORENSICS(`m16-forensics`、新規ホスト argus-logstore 10.0.2.49、認証ログの
    // 改ざん検出、submit auth.log-2026072703)、C03 AFTERMATH(`c03-aftermath`、依頼者 Owen、
    // 新規ホスト met-aftermath 10.0.3.12、C02 の反転 = 動機が読めない1件、submit OP-DUNLIN、
    // 報酬なし)。M14〜M16 は依頼者 Maya。いずれも K04 後の日常業務トーン、Successor/Hidden
    // 観測点なし。詳細は `chapter6.ts`。
    ...CHAPTER6_MISSIONS.map((m) => ({ ...m })),
    // Chapter 7 CHECKMATE: C04 TEMPORARY ALLIANCE(`c04-temp-alliance`、依頼者 Owen、
    // 新規ホスト met-jointreview 10.0.3.13、身元リードの絞り込み = 期間内に結果が出る1本、
    // submit LEAD-RELAY、報酬なし。LEAD-BROKER で Nadia 疑惑を最大化するが未解決のまま。
    // final-showdown の前提)。G05 FINAL KEY(`g05-final-key`、Gareth 最終案件 = CONTRACTOR
    // 決定 Key Mission。`requiresMissionId: c04` + `requiresAlsoMissionId: g04-foothold` で
    // 二重ゲート。`onAccept` で前金 £12,000 入金 + `openGarethFinalOffer`、`submit.onCorrect`
    // で `lockContractor`。submit svc-fedsync、新規ホスト partner-gw 10.0.9.5)。詳細は `chapter7.ts`。
    ...CHAPTER7_MISSIONS.map((m) => ({ ...m })),
    {
      id: "persistence-check",
      title: "追加調査: target-serverの置き土産",
      briefing: [
        "target-server (10.0.2.15) に再びSSH接続せよ(パスワードは前回と同じ)。",
        "/var/log/cron.log を確認し、正規のメンテナンス処理に紛れた不審な定期実行を見つけよ。",
        "見つけたら `submit <値>` で報告せよ。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "target-serverの後始末",
        preview: "侵入経路は塞いだが、念のため定期実行の設定を洗い直してほしい。",
        timestamp: "07/18 20:00",
        displayOrder: 26,
        body: [
          "お疲れ様です。",
          "",
          "先日のtarget-serverの件、root権限を奪われていた侵入経路自体は塞いだ。",
          "ただ、侵入者が何か「居座る」ための仕掛けを残していないか、念のため",
          "確認しておきたい。",
          "",
          "再度 ssh user@10.0.2.15 で接続し(パスワードは前回と同じ)、",
          "/var/log/cron.log を確認してほしい。定期的な処理の中に、明らかに",
          "場違いなものが紛れていないか見てくれ。",
          "",
          "見つかり次第 submit で報告を頼む。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "privilege-escalation",
      submit: {
        answer: "/tmp/.cache/.update.sh",
        decoys: ["/usr/local/bin/backup.sh", "/usr/bin/logrotate"],
        successMessage: "報告を受理。正規の処理に紛れた不審な定期実行を特定。",
        successBanner: [
          "finding : /tmp/.cache/.update.sh — メンテナンス処理に紛れ 2 分間隔で実行",
          "status  : accepted",
        ],
        incorrectMessage: (flag) =>
          `${flag} は場違いな処理ではない。cron.log の中身をもう一度見比べる。`,
        reward: 350,
        rewardLabel: "追加調査報酬(target-serverの後始末)",
        successChat: {
          channelId: "security-team",
          text: "/tmp/.cache/.update.sh か……見た目を取り繕うのが上手いな。潰しておく。ありがとう。",
        },
        incorrectChat: (flag) => ({
          channelId: "security-team",
          text: `${flag}? それは普段からある正規の処理だ。もう一度 cron.log を見比べてくれ。`,
        }),
      },
      completionMode: "report",
      completionReport: {
        toName: "社内セキュリティチーム",
        to: "root@corpsec.co.uk",
        subject: "Re: target-serverの後始末",
        body: [
          "cron.log を確認しました。",
          "",
          "正規のメンテナンス処理に紛れて /tmp/.cache/.update.sh が2分間隔で実行されています。",
          "配置場所・名前ともに正規の処理に見せかけたもので、居座り用の仕掛けとみられます。",
          "",
          "- {name}",
        ],
      },
    },
    // M09 SHADOW CONTACT / C01 NADIA(id: "shadow-contact")は Phase 5 Step 5 unit 5 で
    // Nadia Clarke へ書き直し、`chapter3.ts` の CHAPTER3_MISSIONS へ移設した(上の spread)。
    {
      // 防御パートの入門編チュートリアル(2026-07-28新設、ユーザー要望)。既存の
      // defense-drill-1(時間制限あり・実戦形式)の前段として、時間制限なし・誤操作しても
      // 対応失敗にならない環境で、各コマンドの意味を解説付きでじっくり学べるようにする
      // (`DefenseScenario.untimed`、`DefenseCommand.tutorialNote`)。
      id: "defense-tutorial",
      title: "訓練0: インシデントレスポンス入門",
      kind: "defense",
      briefing: [
        "時間制限はない。まずは調査コマンド ps / ss / crontab -l をそれぞれ実行し、",
        "表示される解説を読んで「何を調べるコマンドか」を確認せよ。",
        "怪しいプロセス・通信・永続化設定を見つけたら、kill / block / remove でそれぞれ対応せよ。",
        "対応関係: ps(プロセス調査)→kill(強制終了) / ss(通信調査)→block(通信遮断) / crontab -l(永続化調査)→remove(設定除去)",
        "正規のものを誤って対応しても、このミッションでは対応失敗にはならない。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "インシデント対応 入門編のご案内",
        preview: "実戦訓練の前に、まずは操作に慣れるための入門編を用意した。",
        timestamp: "07/12 07:00",
        // 受信トレイの並び順(displayOrder)は実際の受信時刻の降順と一致させる必要がある
        // (2026-07-28修正、ユーザー指摘「チュートリアル完了後のメール受信時間が時系列的に
        // おかしい」への対応)。以前は timestamp が log-analysis(07/12 08:41)より後の
        // 12:00になっており矛盾していた。oliver-archive-hunt(1.5)の直後・log-analysis(2)
        // の直前に来るよう displayOrder も 1.7 に修正する(advisor指摘: displayOrderは
        // timestampと独立管理のため、片方だけ直しても一覧の見た目は直らない)。
        displayOrder: 12,
        body: [
          "お疲れ様です。",
          "",
          "この後の実戦形式の訓練に入る前に、まずは操作そのものに慣れてもらうための",
          "入門編を用意しました。こちらには時間制限がなく、コマンドを打つたびに",
          "「そのコマンドが何を調べる/実行するものか」の解説が表示されます。",
          "",
          "焦らず ps → ss → crontab -l の順に試し、見つけた不審な点を",
          "kill / block / remove で一つずつ対応してみてください。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // 攻撃系チュートリアル(onboarding→oliver-archive-hunt)の直後に置き、
      // チュートリアル系ミッションを1つずつ順番に見せる(2026-07-28新設)。
      requiresMissionId: "oliver-archive-hunt",
    },
    {
      id: "defense-drill-1",
      title: "訓練: インシデントレスポンス",
      kind: "defense",
      briefing: [
        "何者かによる侵入を検知した。ps / ss / crontab -l で調査し、",
        "kill / block / remove で対応せよ。キルチェーンが最終段階に達する前が勝負だ。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "インシデント対応訓練のお願い",
        preview: "侵入対応(インシデントレスポンス)の訓練環境を用意した。",
        timestamp: "07/12 07:30",
        // defense-tutorial(displayOrder 12, 07/12 07:00)の直後に来る訓練メール。本編スパイン外の
        // 枝(誰も前提にしない)なので、次のスパイン節 log-analysis(13, 07/12 08:41)より手前に置く。
        displayOrder: 12.5,
        body: [
          "お疲れ様です。",
          "",
          "実戦を想定した侵入対応(インシデントレスポンス)の訓練環境を用意しました。",
          "本番の依頼ではありませんが、いずれ来る本物の攻撃に備えて、",
          "手が空いたときに試しておいてください。",
          "",
          "調査(ps/ss/crontab -l)で侵入の痕跡を見つけ、封じ込め(kill/block)と",
          "根絶(remove)で対応してください。焦って無関係のプロセスや通信を",
          "巻き込むと、かえって被害が広がります。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // 2026-07-28変更: 以前は前提なしで常時挑戦可能だったが、チュートリアル系ミッションを
      // 1つずつ順番に見せる導線に合わせ、入門編(defense-tutorial)完了後に表示するよう変更。
      // log-analysisの前提には含めない(時間制限あり・負けうるミッションを本編の前提に
      // すると詰む経路ができるため、advisor指摘)。あくまでオプションの訓練のまま。
      requiresMissionId: "defense-tutorial",
    },
    {
      id: "repeat-offender",
      title: "ミッション4: 消えた痕跡",
      briefing: [
        "/var/log/access.log を解析し、前回(192.168.1.100)と同じ手口のIPを特定せよ。",
        "アクセス対象・User-Agentなど手口の一致点に注目し、無関係なアクセスと区別すること。",
        "特定したら `submit <IP>` で報告せよ。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "追加調査: 同一犯の可能性",
        preview: "先日のIPが、別の日にも似た手口で動いていた形跡がある。同一犯か確認してほしい。",
        timestamp: "07/19 09:00",
        displayOrder: 27,
        body: [
          "先日報告してもらった不正アクセスの件で、別の日のログにも似た動きが残っていました。",
          "",
          "同じ相手かどうか、こちらではまだ判断していません。",
          "access.log を見て、前回と同じ手口の送信元があるか確認してください。",
          "",
          "見つかったら報告をお願いします。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // Phase 5 Step 2+3: v2(docs/03)Ch2 の K01 CLEAN TRACE。前提は persistence-check。
      // ショックのトリガーはここから剥がし、K04 THE GAMBIT の防御戦クリアへ移した
      // (docs/03「K04 THE GAMBIT: ... 終了後、数時間の時間跳躍」)。よって完了直後の
      // 専属演出は無くなり、通常の Mission Clear 演出でよい(skipCompletionFx を外した)。
      requiresMissionId: "persistence-check",
      submit: {
        answer: "198.51.100.77",
        decoys: ["203.0.113.55", "45.33.12.9"],
        successMessage:
          "報告を受理。前回(192.168.1.100)と同一手口の再アクセス元として 198.51.100.77 を特定。",
        successBanner: [
          "finding : 198.51.100.77 が /admin/login.php へ同一パス・同一 User-Agent で再アクセス",
          "note    : 前回の侵入者と手口が一致。単発ではなく継続的な試行とみられる",
          "status  : accepted",
        ],
        incorrectMessage: (flag) =>
          `${flag} は手口が一致しない。access.log の対象パス・User-Agent を前回の記録と見比べる。`,
        reward: 400,
        rewardLabel: "追加調査報酬(再アクセス元の特定)",
        successChat: {
          channelId: "security-team",
          text: "198.51.100.77、確認した。同じ動きですね。こちらでも追います。",
        },
        incorrectChat: (flag) => ({
          channelId: "security-team",
          text: `${flag}? いや、それは違う。もう一度 access.log を洗い直してくれ。慌てず手口の一致点を見比べてほしい。`,
        }),
      },
      completionMode: "report",
      completionReport: {
        toName: "社内セキュリティチーム",
        to: "root@corpsec.co.uk",
        subject: "Re: 消えた痕跡 — 再アクセス元の特定",
        body: [
          "access.log の解析結果です。",
          "",
          "前回(192.168.1.100)と同一のパス・User-Agent で再アクセスしている送信元は 198.51.100.77。",
          "対象は /admin/login.php。手口の一致から、同一の攻撃者による継続的な試行とみられます。",
          "",
          "- {name}",
        ],
      },
    },
    {
      id: "defense-drill-2",
      title: "訓練: なりすましへの対応",
      kind: "defense",
      briefing: [
        "ps / ss / crontab -l で調査し、囮に惑わされず本物の悪性エントリを見極めよ。",
        "kill / block / remove で対応せよ。名前だけで判断せず、綴りやポートまで見比べること。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "追加の訓練: なりすまし対策",
        preview: "巧妙になりすます侵入者への対応訓練を追加した。",
        timestamp: "07/19 21:00",
        displayOrder: 30.3,
        body: [
          "お疲れ様です。",
          "",
          "最近の侵入者は、正規のプロセス名に酷似した偽装(なりすまし)を使うケースが",
          "増えています。名前だけで「いかにも怪しい」ものを処理すればいいわけでは",
          "ありません。",
          "",
          "今回の訓練環境では、一見無害に見えるものの中に本物の脅威が、逆に",
          "見慣れないものの中に無害なものが混ざっています。焦らず、綴り・ポート・",
          "永続化設定との整合性まで見比べてから対応してください。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "repeat-offender",
    },
    {
      id: "defense-drill-3",
      title: "訓練: 幾重の永続化への対応",
      kind: "defense",
      briefing: [
        "ps / ss / crontab -l で調査せよ。同じ名前のプロセスが複数いないか、1つ倒しただけで",
        "満足せず必ず確認すること。永続化は1箇所とは限らない。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "追加の訓練: 多重永続化対策",
        preview: "根絶したはずの侵入者が居座り続ける事例への対応訓練を追加した。",
        timestamp: "07/19 22:00",
        displayOrder: 30.6,
        body: [
          "お疲れ様です。",
          "",
          "最近、根絶したはずのプロセスが何度も復活するという報告が増えています。",
          "調べると、永続化の仕込みが1箇所ではなく、cron・SSHの鍵・systemdなど",
          "複数の経路に分散しているケースがほとんどでした。",
          "",
          "今回の訓練環境でも、倒したと思っても油断しないでください。1つ処理して",
          "満足せず、必ず調査コマンドで確認し直す癖をつけてください。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "repeat-offender",
    },
    {
      // ラスボス戦 = v2 FINAL LOKI'S GAMBIT(`docs/03` `docs/04`)。AEGIS Trust Network
      // 攻撃阻止。BLOCK / TRACE / CONNECT HOST の3帰結(Phase 5 Step 1 で `createAegisFinalScenario`
      // + `routeActions` として実装済み)。CONTRACTOR ロック時は main.ts が Final をスキップして
      // 直接エンディングへ。Phase 5 Step 2+3 で前提を本編スパイン末尾 C04 TEMPORARY ALLIANCE へ。
      id: "final-showdown",
      title: "AEGIS: 緊急対応",
      kind: "defense",
      briefing: [
        "AEGIS Trust Network で異常な信頼伝播を確認。",
        "連携先への波及を止める。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "AEGIS: 緊急対応",
        preview: "AEGIS側で異常な信頼伝播を確認。対応に入ってください。",
        timestamp: "08/06 09:00",
        displayOrder: 75,
        body: [
          "AEGIS側で緊急対応に入りました。",
          "",
          "UK側の信頼経路で不正な伝播を確認しています。",
          "Shaw捜査官も作戦に入っています。",
          "",
          "接続を開きます。準備できたら入ってください。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "c04-temp-alliance",
      // 完了直後にmain.tsのplayEndingSequenceでエンディング分岐演出が起動するため、
      // Mission Clear演出とは共存させない(design memo参照)。
      skipCompletionFx: true,
    },
    // Phase 5 Step 2+3(章立て再構成): v2(`docs/03`)のミッションスロットのうち未実装のものを
    // `requiresMissionId` グラフのノードとして置く仮ミッション。詳細は`placeholderMissions.ts`参照。
    // 配列末尾に置くのは、`submit` 誤答時の incorrectMessage が定義順で先勝ちのため
    // (既存ミッション優先。仮ミッションは answer="done" 固定なので実害はないが方針を踏襲)。
    // 浅いコピーを取る理由は CHAPTER1_MISSIONS と同じ(可変フラグの共有回避)。
    ...PLACEHOLDER_MISSIONS.map((m) => ({ ...m })),
    // ゲーム開始前からのメールのやり取りがあった、という生活感を出すための読み物メール
    // (flavor mail、2026-07-28新設)。前提なし・既読で登録し、displayOrderが負のため
    // 受信トレイの一番下にまとまって表示される。詳細は`flavorMails.ts`参照。
    ...FLAVOR_MAILS.map((m) => ({ ...m })),
  ]);

  accept(missionId: string): Mission | undefined {
    const mission = this.missions.find((m) => m.id === missionId);
    if (mission) mission.accepted = true;
    return mission;
  }

  /** メール詳細を開いた際に既読にする。ミッション受注(accept)とは独立した契機。 */
  markRead(missionId: string): void {
    const mission = this.missions.find((m) => m.id === missionId);
    if (mission) mission.read = true;
  }

  /**
   * 受注済み・未完了・報告未提出・submit対応の各ミッションから、提出値と一致する解答を持つものを探す。
   * **ここでは完了処理をしない**(2026-09-07)。呼び出し元(コマンド層)が結果を見て
   * `markObjectiveSatisfied` を呼ぶ。
   */
  submit(flag: string, print: MissionPrintFn, printError: MissionPrintFn): SubmitResult {
    const candidates = this.missions.filter(
      (m) => m.accepted && !m.completed && !m.reportReady && m.submit,
    );
    if (candidates.length === 0) {
      print("現在submitで解答できるミッションはありません。");
      return { status: "no-active-mission" };
    }
    const match = candidates.find((m) => m.submit!.answer === flag);
    if (match) {
      return { status: "correct", mission: match };
    }
    // 複数の未完了submitミッションが同時に進行中の場合、不正解メッセージはmissions配列の
    // 定義順で先に来る方(受注した順とは限らない)を採用する。
    const target = candidates[0];
    printError(target.submit!.incorrectMessage(flag));
    return { status: "incorrect", mission: target };
  }

  /**
   * 技術的な完了条件を満たした(2026-09-07、`docs/15`)。
   * - report 方式: `reportReady` を立てるだけ。報酬 / CHAT / 次ミッション解放 / 完了演出は出さない。
   * - immediate 方式: そのまま `finalizeMission` へ流し、正式完了させる。
   * 既に完了済み / `reportReady` 済み / 未定義なら undefined(冪等)。
   */
  markObjectiveSatisfied(
    missionId: string,
    ctx: MissionFinalizeContext,
  ): { mode: "report" | "immediate"; mission: Mission } | undefined {
    const mission = this.missions.find((m) => m.id === missionId);
    if (!mission || mission.completed || mission.reportReady) return undefined;
    if (missionCompletionMode(mission) === "report") {
      mission.reportReady = true;
      return { mode: "report", mission };
    }
    this.finalizeMission(missionId, ctx);
    return { mode: "immediate", mission };
  }

  /**
   * 案件の正式完了(2026-09-07、`docs/15`)。完了に伴う副作用を一箇所に集約する:
   * `completed = true` / `reportReady` クリア / `submit.onCorrect` / 報酬入金
   * (`submit.reward` または `Mission.reward`) / `submit.successChat` `successChatExtra`
   * `Mission.completionChat` / `notifyCompleted`(= Mission Clear 演出・次ミッション解放・
   * Insight・オートセーブ・Gareth chain 判定)。
   * 既に完了済み / 未定義なら undefined(冪等 = 報告の再送でも二重発火しない)。
   * `[BANK]` 行の TERMINAL 表示は呼び出し元が戻り値の `reward` を見て行う。
   */
  finalizeMission(
    missionId: string,
    ctx: MissionFinalizeContext,
  ): { mission: Mission; reward?: { amount: number; label: string } } | undefined {
    const mission = this.missions.find((m) => m.id === missionId);
    if (!mission || mission.completed) return undefined;
    // この完了を checkpoint とする skip 判定は「完了前から放置されていた gig」だけを対象にする。
    // completed = true にする前にスナップショットを撮る(この完了で初めて可視化される gig を除外)。
    this.lastCheckpointPendingGigIds = new Set(this.pendingGigIds());
    // 副作用の順序(`docs/15` §1.6): completed → 報酬 → CHAT → route/Gareth 副作用(onCorrect)
    // → notifyCompleted(= 完了リスナー: 次ミッション解放 / Gareth skip 判定 / 完了演出 / autosave)。
    // すべて「正式完了」時のみ。report 方式では completeRootEscalation / submit / MailView 送信の
    // いずれの経路もここにしか来ないため、報告送信前に副作用が漏れることはない。
    mission.completed = true;
    mission.reportReady = false;

    let reward: { amount: number; label: string } | undefined;
    const cfg = mission.submit;
    if (cfg) {
      if (cfg.reward > 0) {
        ctx.depositToBank(cfg.rewardLabel, cfg.reward);
        reward = { amount: cfg.reward, label: cfg.rewardLabel };
      }
      if (cfg.successChat) ctx.sendChat(cfg.successChat.channelId, cfg.successChat.text);
      if (cfg.successChatSequence) {
        const { channelId, npcLines } = cfg.successChatSequence;
        if (ctx.startChatSequence) ctx.startChatSequence(channelId, `${mission.id}-success`, npcLines);
        else for (const line of npcLines) ctx.sendChat(channelId, line);
      } else if (cfg.successChatExtra) {
        ctx.sendChat(cfg.successChatExtra.channelId, cfg.successChatExtra.text);
      }
    }
    if (mission.reward) {
      ctx.depositToBank(mission.reward.label, mission.reward.amount);
      reward = { amount: mission.reward.amount, label: mission.reward.label };
    }
    if (mission.completionChat) {
      ctx.sendChat(mission.completionChat.channelId, mission.completionChat.text);
    }
    // route / Gareth chain 等の状態副作用(G_KEY の lockContractor、G01〜G04 の
    // recordGarethCompletion 等)は報酬・CHAT の後、完了リスナーの前。
    cfg?.onCorrect?.(ctx.gameState);

    this.notifyCompleted(mission);
    return { mission, reward };
  }

  /**
   * ミッション2(privilege-escalation)を sudo 成功経路で「技術条件達成」にする。
   * report 方式なら `reportReady` を立てるだけ、immediate 方式なら正式完了する。
   * 既に完了済み / 未定義なら undefined(冪等)。呼び出し元は戻り値を見て演出する。
   */
  completeRootEscalation(
    print: MissionPrintFn,
    ctx: MissionFinalizeContext,
  ): { mode: "report" | "immediate"; mission: Mission } | undefined {
    print("root 権限を取得。特権昇格の経路を確認した。");
    return this.markObjectiveSatisfied("privilege-escalation", ctx);
  }

  /** 防御コンソール等、TERMINAL以外のUIから完了フラグを立てるための汎用メソッド。 */
  markCompleted(missionId: string): void {
    const mission = this.missions.find((m) => m.id === missionId);
    if (!mission || mission.completed) return;
    this.lastCheckpointPendingGigIds = new Set(this.pendingGigIds());
    mission.completed = true;
    this.notifyCompleted(mission);
  }

  /**
   * セーブ用に、各ミッションの実行時フラグだけを書き出す(`docs/15` item 11)。
   * 静的な定義(briefing / mail / submit 等)は保存しない = コンテンツ側の変更が
   * 古いセーブへそのまま反映される。
   */
  snapshotRunState(): MissionRunState[] {
    return this.missions.map((m) => ({
      id: m.id,
      accepted: m.accepted,
      completed: m.completed,
      read: m.read,
      reportReady: m.reportReady ?? false,
      mailOpenEffectFired: m.mailOpenEffectFired ?? false,
      retired: m.retired ?? false,
    }));
  }

  /**
   * セーブから実行時フラグを復元する。**`notifyCompleted` を経由せず直接代入する**ため、
   * 過去に完了済みのミッションの `onMissionCompleted` リスナー(Mission Clear 演出・
   * Insight 通知等)は再生されない = restore-safe(`docs/15` §12「restore時の副作用」)。
   * セーブに無い id(コンテンツ追加後の新ミッション)は既定値のまま据え置く。
   */
  restoreRunState(states: MissionRunState[]): void {
    const byId = new Map(states.map((s) => [s.id, s]));
    for (const m of this.missions) {
      const s = byId.get(m.id);
      if (!s) continue;
      m.accepted = s.accepted;
      m.completed = s.completed;
      m.read = s.read;
      // 復元時は「技術条件達成済み・報告未送信」も保持する(完了済みなら reportReady は無視)。
      m.reportReady = !s.completed && (s.reportReady ?? false);
      m.mailOpenEffectFired = s.mailOpenEffectFired ?? false;
      m.retired = s.retired ?? false;
    }
  }
}

/** セーブに書き出すミッション1件ぶんの実行時フラグ(`docs/15` item 11)。 */
export interface MissionRunState {
  id: string;
  accepted: boolean;
  completed: boolean;
  read: boolean;
  /** report 方式で技術条件達成済み・完了報告メール未送信(2026-09-07)。 */
  reportReady?: boolean;
  mailOpenEffectFired?: boolean;
  retired?: boolean;
}
