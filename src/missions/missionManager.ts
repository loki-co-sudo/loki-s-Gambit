import { CHAPTER1_MISSIONS } from "./chapter1";
import { CHAPTER2_MISSIONS } from "./chapter2";
import { CHAPTER3_MISSIONS } from "./chapter3";
import { FLAVOR_MAILS } from "./flavorMails";
import { PLACEHOLDER_MISSIONS } from "./placeholderMissions";
import { GameState } from "../state/gameState";
import { lockContractor, recordGarethCompletion } from "../state/routeDecision";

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
  /** 不正解時にCHATへ届けるメッセージ(省略可、提出した値を受け取って組み立てる)。 */
  incorrectChat?: (submittedFlag: string) => { channelId: string; text: string };
  /** 正解時にGameStateへ副作用を適用する汎用フック(2026-07-28新設)。個別の単発フラグでは
   *  表現しきれない副作用(Gareth chain の進行度更新など)をミッションごとに任意で指定できる。
   *  CommandContext全体ではなくGameStateだけを渡すのは、missionManager.tsが
   *  shell/context.tsを import すると循環参照になるため(context.ts側がMissionManagerを import 済み)。
   *  (Phase 5 Step 2+3: ショック/ボス戦の起動は submit フラグ経由をやめ、K04/M08/M12 の
   *   防御ミッション(kind: "defense")のクリアに紐づけた。旧 triggersShock / triggersBoss2 /
   *   triggersBoss3 は撤去。) */
  onCorrect?: (gameState: GameState | undefined) => void;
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
  /** 省略時は既存の攻撃/ログ解析ミッション(TERMINAL)。"defense"は防御コンソールを起動する。
   *  "info"は受注・完了の概念を持たない読み物メール(2026-07-28新設、flavor mail)。
   *  MAIL上では「▶ ミッション開始」を出さず、既読/未読の切り替えのみで完結する。 */
  kind?: "attack" | "defense" | "info";
  /** true の場合、バイト連鎖ミッション(裏バイト)としてMAIL上で見た目・文脈を区別する
   *  (2026-07-28新設、design memo「バイト連鎖ミッションの段階設計」参照)。メインの社内
   *  セキュリティ/shadow-netの依頼とは独立したチェーンで、受注しなければ降りられる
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
  /** kind: "defense" のミッションをクリアしたとき CHAT へ届ける1通(2026-09-06新設、Phase 5 Step 5 unit 4)。
   *  submit ミッションの `submit.successChat` にあたるもの。防御ミッションは submit を持たないため
   *  Mission 直下に置き、main.ts の防御コンソール onFinish(勝利)から `reward` と一緒に発火する。 */
  completionChat?: { channelId: string; text: string };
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
    if (this.testModeUnlockAll) return true;
    if (!mission.requiresMissionId) return true;
    const prerequisite = this.missions.find((m) => m.id === mission.requiresMissionId);
    return prerequisite?.completed ?? false;
  }

  private notifyCompleted(mission: Mission): void {
    for (const listener of this.completionListeners) listener(mission);
  }

  readonly missions: Mission[] = [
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
      // 素の一言。断片 + 評価 + 待ちの型。表層は駆け出しの独りごと、True では淡々とした
      // ログ行として再読される。
      insightOnComplete: "……終わった。悪くない。次が来るまで、少し待つ。",
      submit: {
        answer: "letmein123",
        decoys: ["MindTheGap1", "admin", "harbourside-goods"],
        successMessage: "正解！ 初期設定のままの管理者パスワードを発見した。ミッション0クリア。",
        successBanner: [
          "[CHECK COMPLETE] -----------------------------------",
          "  発見: 管理者パスワードが初期設定のまま(letmein123)",
          "  評価: 基本を押さえた丁寧な確認 — ミッション0 CLEAR",
          "-----------------------------------------------------",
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
        successMessage: "正解！ 引き継ぎメモに書かれていた設定値を特定した。ミッション0.5クリア。",
        successBanner: [
          "[SEARCH COMPLETE] ----------------------------------",
          "  発見: /srv/backups/2021/config/settings.txt (legacy-admin-2021)",
          "  評価: 探索コマンドを使いこなした — ミッション0.5 CLEAR",
          "-----------------------------------------------------",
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
        successMessage: "正解！ 不正アクセス元IP 192.168.1.100 を特定した。ミッション1クリア。",
        successBanner: [
          "[ANALYSIS COMPLETE] -------------------------------",
          "  侵入元IP 192.168.1.100 が auth.log の Failed password 行と一致",
          "  評価: 迅速な追跡 — ミッション1 CLEAR",
          "---------------------------------------------------",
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
    // Chapter 3 SHADOW の M08 INCIDENT RESPONSE(kind: "defense"、依頼者 社内セキュリティチーム)。
    // Phase 5 Step 5 unit 4 で仮ミッションから差し替えた。詳細は `chapter3.ts` 参照。
    ...CHAPTER3_MISSIONS.map((m) => ({ ...m })),
    {
      id: "privilege-escalation",
      title: "ミッション2: 特権昇格",
      briefing: [
        "target-server (10.0.2.15) に侵入し、root権限を奪取せよ。",
        "`sudo -l` で実行可能なコマンドを確認し、脆弱な設定を悪用せよ。",
      ],
      mail: {
        fromName: "差出人不明",
        from: "handler@shadow-net.onion",
        subject: "次の標的: target-server の掌握",
        preview: "target-server (10.0.2.15) に侵入し、rootを取れ。",
        timestamp: "07/18 12:00",
        displayOrder: 25,
        body: [
          "例の件、調査ご苦労だった。",
          "",
          "次はこちらの標的だ: target-server (10.0.2.15)。",
          "nmap で下調べをし、必要ならパスワード辞書での突破も視野に入れろ。",
          "",
          "内部に入ったら sudo -l で権限設定を確認しろ。",
          "詰めが甘い管理者なら、隙が残っているはずだ。",
          "",
          "- 差出人不明",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // Phase 5 Step 2+3: v2(docs/03)Ch2 の M06 PRIVILEGE。前提を M04 EXPOSED
      // REPOSITORY(仮置き)へ。M05 EASY MONEY(= gig-osint-intake)は任意の枝なので前提にしない。
      requiresMissionId: "m04-exposed-repo",
      // このミッションはsubmitではなくsudo成功(completeRootEscalation)で完了するため、
      // 報酬はsubmit.rewardではなくMission直下のrewardで持つ。nmap→hydra→ssh→sudoの
      // 複合手順を要する序盤ミッションのため、ログ直読み系(£300〜£450)より上に置く。
      reward: { amount: 500, label: "ミッション2報酬(特権昇格)" },
      // (Phase 3で記憶グリッチ演出を撤去したため `skipCompletionFx` も外した。
      //  root奪取時は通常どおり Mission Clear 演出が出る。)
    },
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
        successMessage: "正解！ 不審な定期実行(/tmp/.cache/.update.sh)を発見した。追加調査クリア。",
        successBanner: [
          "[ANALYSIS COMPLETE] -------------------------------",
          "  /tmp/.cache/.update.sh が正規のメンテナンス処理に紛れて2分おきに実行",
          "  評価: 永続化の痕跡を発見 — 追加調査 CLEAR",
          "---------------------------------------------------",
        ],
        incorrectMessage: (flag) =>
          `不正解: ${flag} は場違いな処理ではない。cron.log の中身をもう一度見比べよ。`,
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
    },
    {
      id: "shadow-contact",
      title: "shadow-netからの依頼: 情報屋のサーバー",
      briefing: [
        "小さなサーバー dropzone (10.0.2.88) を調査せよ。",
        "nmapで下調べをし、必要ならパスワード辞書での突破も視野に入れろ。",
        "/var/log/auth.log を確認し、他と毛色の違うログイン記録のユーザー名を特定せよ。",
        "見つけたら `submit <値>` で報告せよ。",
      ],
      mail: {
        fromName: "差出人不明",
        from: "handler@shadow-net.onion",
        subject: "情報屋のサーバーを洗ってくれ",
        preview: "ある小さなサーバーに、ロキと繋がりのある人物が出入りしているという噂がある。",
        timestamp: "07/20 09:00",
        displayOrder: 31,
        body: [
          "こっちにも独自の伝手がある。",
          "",
          "ある情報屋が運用している小さなサーバー(dropzone, 10.0.2.88)に、",
          "例の「ロキ」と繋がりのある人物が出入りしているという噂を掴んだ。",
          "",
          "こちらとしても、ロキとの接点を確保しておきたい。悪いようにはしない",
          "話だ、うまく使えれば向こうにとっても損はないはずだからな。",
          "",
          "中に入って /var/log/auth.log を確認し、他の利用者と毛色の違う",
          "ログイン記録があれば、そのユーザー名を報告してくれ。",
          "",
          "- 差出人不明",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // Phase 5 Step 2+3: v2(docs/03)Ch3 の C01 NADIA / M09 SHADOW CONTACT を兼ねる
      // (docs/15 対応表)。前提は Ch3 冒頭の M08 INCIDENT RESPONSE(仮置き)。
      requiresMissionId: "m08-incident-response",
      submit: {
        answer: "l0ki_ghost",
        decoys: ["support", "shadowfax"],
        successMessage: "正解！ 不審なユーザー名 l0ki_ghost を特定した。依頼クリア。",
        successBanner: [
          "[ANALYSIS COMPLETE] -------------------------------",
          "  l0ki_ghost のみ外部IP(45.77.12.30)から深夜にログイン、他は内部IPからの定常アクセス",
          "  評価: 毛色の違いから特定 — shadow-netの依頼 CLEAR",
          "---------------------------------------------------",
        ],
        incorrectMessage: (flag) =>
          `不正解: ${flag} は他の利用者と同じ、いつも通りのアクセスに見える。auth.log をもう一度見比べよ。`,
        reward: 450,
        rewardLabel: "shadow-netからの報酬(情報屋のサーバー)",
        successChat: {
          channelId: "shadow-net",
          text: "l0ki_ghost……確認した。この線はこっちで追ってみる。良い仕事だ。",
        },
        incorrectChat: (flag) => ({
          channelId: "shadow-net",
          text: `${flag}? それは他の連中と変わらない、いつも通りのアクセスだ。もう一度 auth.log を洗い直してくれ。`,
        }),
      },
    },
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
          "お疲れ様です。",
          "",
          "先日報告してもらった不正アクセスの件、実はその後も動きがあった。",
          "数日後、同じ手口とおぼしきアクセスが別のIPから記録されている。",
          "",
          "こちらの見立てでは、これは単発の愉快犯ではない。巷で「ロキ」と",
          "呼ばれている腕利きのハッカーが絡んでいる可能性がある。もしそう",
          "なら、この機会に尻尾を掴んでおきたい。",
          "",
          "/var/log/access.log を解析し、前回の侵入者と同一の手口を使って",
          "いるIPアドレスを特定してほしい。特定でき次第 submit で報告を頼む。",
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
        successMessage: "正解！ 前回と同じ手口のIP 198.51.100.77 を特定した。ミッション4クリア。",
        successBanner: [
          "[ANALYSIS COMPLETE] -------------------------------",
          "  198.51.100.77 が /admin/login.php への同一手口・同一User-Agentで一致",
          "  評価: 手口の相関から追跡 — ミッション4 CLEAR",
          "---------------------------------------------------",
        ],
        incorrectMessage: (flag) =>
          `不正解: ${flag} は手口が一致しない。access.log の対象パス・User-Agentを見比べよ。`,
        reward: 400,
        rewardLabel: "ミッション4報酬(追加調査)",
        successChat: {
          channelId: "security-team",
          text: "198.51.100.77 だな、確認した。前回と同じ手口か…厄介な奴だ。引き続き警戒を頼む。",
        },
        incorrectChat: (flag) => ({
          channelId: "security-team",
          text: `${flag}? いや、それは違う。もう一度 access.log を洗い直してくれ。慌てず手口の一致点を見比べてほしい。`,
        }),
      },
    },
    // 裏バイト①・②は意図的にmissions配列の末尾に置いてある。MissionManager.submitは
    // 誤答時、受注中・未完了のsubmit対応ミッションが複数あると配列の定義順で先に来る方の
    // incorrectMessage/incorrectChatを採用するため、末尾に置くことでメインライン側の
    // ミッションが優先されるようにしている(2026-07-28、advisor指摘を受けて明文化)。
    {
      id: "gig-osint-intake",
      title: "裏バイト①: 競合調査、下請けの下請け",
      isGig: true,
      briefing: [
        "ホームディレクトリの gigs/meridian/ を確認せよ。",
        "brief.txt の指示に従い、公開情報を整形する(curl / whois / dig は自由に使ってよい)。",
        "納品確認コードが分かったら `submit <コード>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【求人】競合調査の下請け、単発OK",
        preview: "簡単な公開情報の整形作業です。curl/whois/digが使えれば十分、単発で構いません。",
        timestamp: "07/15 11:00",
        displayOrder: 21,
        body: [
          "はじめまして。",
          "",
          "弊社は複数のリサーチ会社から下請け業務を受けている仲介です。",
          "今回、競合調査案件の一部として、指定企業の公開情報(役員・拠点・",
          "取引先など)を集めて整形してもらえる方を探しています。",
          "",
          "難しいスキルは不要です。curl / whois / dig あたりで十分揃う内容で、",
          "作業時間は長くても1時間程度かと思います。",
          "",
          "詳細と生データはホームディレクトリの gigs/meridian/ に置いています。",
          "brief.txt を確認してください。",
          "",
          "この規模の作業にしては報酬を弾んでいます。単発なので、気軽に",
          "受けてもらえれば。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      // Phase 5 Step 2+3: v2(docs/03)Ch2 の M05 EASY MONEY(Gareth 初回案件)。
      // 前提を repeat-offender から M04 EXPOSED REPOSITORY へ前倒し。gig 連鎖は本編スパイン
      // 外の任意の枝(受けなければ降りられる)。
      requiresMissionId: "m04-exposed-repo",
      submit: {
        answer: "RELAY-4471",
        decoys: ["RC-2291"],
        successMessage: "正解！ 納品確認コード RELAY-4471 を報告した。裏バイト①クリア。",
        successBanner: [],
        incorrectMessage: (flag) => `不正解: ${flag} は納品確認コードと一致しない。brief.txt をもう一度確認せよ。`,
        reward: 150,
        rewardLabel: "裏バイト①報酬(競合調査の整形)",
        successChat: {
          channelId: "gig-broker",
          text: "確認しました、綺麗にまとめてもらえて助かります。またお願いしたい案件があれば連絡します。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? それらしいコードが見当たりません。brief.txt に書いてあるはずなので、もう一度見てもらえますか。`,
        }),
        // Gareth chain(v2 docs/13)を1件完遂。連続スルーカウンタを0へ戻し、
        // garethChainStatus を active へ(inactive のときだけ)。
        onCorrect: (gs) => {
          if (gs) recordGarethCompletion(gs);
        },
      },
    },
    {
      id: "gig-recon-sweep",
      title: "裏バイト②: クライアントの外形調査",
      isGig: true,
      briefing: [
        "outpost-relay (10.0.4.12) を nmap で下調べせよ。",
        "http://10.0.4.12/ に対して gobuster でディレクトリを探索し、目立って怪しいパスを見つけよ。",
        "見つけたら `submit <パス>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【続報】次の案件、単価アップです",
        preview: "前回の仕事ぶりを見込んで次をお願いしたいです。今回は外形調査、単価も上げます。",
        timestamp: "07/16 10:20",
        displayOrder: 22,
        body: [
          "前回はありがとうございました、助かりました。",
          "",
          "実はもう一件お願いしたい案件があります。今回はクライアントが",
          "自社の外部公開範囲(アタックサーフェス)を把握したいそうで、",
          "外から簡単に診断してレポートしてほしいとのことです。",
          "",
          "対象は outpost-relay (10.0.4.12) です。nmapで下調べした後、",
          "http://10.0.4.12/ にgobusterをかけて、公開されているパスを",
          "洗い出してください。特に目立って怪しいパスがあれば、それを",
          "報告してもらえれば十分です。",
          "",
          "前回の仕事ぶりを見込んでの指名なので、単価も上げています。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "gig-osint-intake",
      submit: {
        answer: "/vpn-portal",
        decoys: ["/status", "/backup"],
        successMessage: "正解！ 怪しいパス /vpn-portal を発見した。裏バイト②クリア。",
        successBanner: [
          "[SCAN COMPLETE] -------------------------------",
          "  /vpn-portal — クライアントの外形調査にしては場違いな内部向けパス",
          "  評価: 外形マッピング完了 — 裏バイト② CLEAR",
          "-------------------------------------------------",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} はよくある公開パスに見える。gobusterの結果をもう一度見比べよ。`,
        reward: 550,
        rewardLabel: "裏バイト②報酬(外形調査)",
        successChat: {
          channelId: "gig-broker",
          text: "/vpn-portal ですね、確認しました。さすがです。またすぐ次をお願いするかもしれません。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? それはよく見るパスですね。もう少し目立って場違いなものを探してもらえますか。`,
        }),
        // Gareth chain(v2 docs/13)を1件完遂。ボス2(なりすまし)のストーリー版は
        // Phase 5 Step 2+3 で M08 INCIDENT RESPONSE(kind: "defense")へ移した
        // (旧 triggersBoss2 の配線は撤去。Gareth は PROJECT 960 / ロキと無関係、docs/09)。
        onCorrect: (gs) => {
          if (gs) recordGarethCompletion(gs);
        },
      },
    },
    {
      id: "gig-directory-pull",
      title: "裏バイト③: 従業員台帳の移行作業",
      isGig: true,
      briefing: [
        "hydra -l <ユーザー名> -P <辞書ファイル> ssh://<IP> でmeridian-hrのパスワードを割り出せ(辞書ファイルはgigs/meridian/に用意済み)。",
        "sshでログインし、台帳データを確認せよ。",
        "outpost-relayの管理者権限を持つ人物のユーザー名(小文字)を `submit <ユーザー名>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【続報】移行作業の下請け、単価さらにアップ",
        preview: "前回同様、指名でお願いしたい案件です。今回は古い台帳データの移行絡みです。",
        timestamp: "07/17 09:40",
        displayOrder: 23,
        body: [
          "いつもお世話になっています。",
          "",
          "クライアントが古いシステムを退役させるにあたり、台帳データの移行が",
          "必要になりました。ただ、退役予定機のログイン情報が社内でも",
          "行方不明になっているらしく、まずは接続確認からお願いしたいです。",
          "",
          "対象は meridian-hr (10.0.5.30) です。効率のため、こちらで",
          "用意した辞書ファイルをホームディレクトリの gigs/meridian/ に",
          "置いておきました(wordlist-legacy.txt)。",
          "",
          "ログインできたら export/ 以下の台帳データを確認し、この",
          "システムの管理者権限を持つ人物のユーザー名を報告してください。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "gig-recon-sweep",
      submit: {
        answer: "t.abara",
        decoys: ["m.okoye", "l.whitfield", "s.ng"],
        successMessage: "正解！ 管理者権限を持つユーザー名 t.abara を特定した。裏バイト③クリア。",
        successBanner: [
          "[ACCESS COMPLETE] -------------------------------",
          "  t.abara — meridian-hr台帳上、outpost-relay VPN gatewayの管理権限を保持",
          "  評価: 認証情報の特定完了 — 裏バイト③ CLEAR",
          "---------------------------------------------------",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} は管理者権限を持つ人物と一致しない。台帳データをもう一度確認せよ。`,
        reward: 700,
        rewardLabel: "裏バイト③報酬(台帳移行作業)",
        successChat: {
          channelId: "gig-broker",
          text: "t.abara ですね、確認しました。想定より早いですね、助かります。次もお願いするかもしれません。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? 台帳上ではその人物に管理権限は見当たりません。もう一度確認してもらえますか。`,
        }),
        // Gareth chain(v2 docs/13)を1件完遂。
        onCorrect: (gs) => {
          if (gs) recordGarethCompletion(gs);
        },
      },
    },
    {
      id: "gig-vpn-foothold",
      title: "裏バイト④: VPNゲートウェイへの疎通確認",
      isGig: true,
      briefing: [
        "ssh staff@10.0.4.12 でoutpost-relayに接続せよ(パスワードは前回割り出したものを使い回せ)。",
        "接続後、内部のネットワーク構成を確認し、制限区画のサブネットを `submit <サブネット>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【続報】VPN疎通確認のお願い",
        preview: "保守用VPNの疎通確認だけお願いしたいです。中のログを見るだけで結構です。",
        timestamp: "07/18 10:05",
        displayOrder: 24,
        body: [
          "毎回助かっています。",
          "",
          "見つけていただいたアカウントを使って、保守用VPN(outpost-relay、",
          "10.0.4.12)に一度ログインしてもらえますか。中の疎通ログを",
          "確認するだけの軽い作業です。",
          "",
          "アカウントは staff、パスワードは前回割り出したものと同じはずです",
          "(システム移行の都合で使い回されているようです)。",
          "",
          "接続できたら、内部のネットワーク構成(ルーティング情報)を",
          "確認して、報告してください。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "gig-directory-pull",
      submit: {
        answer: "10.0.9.0/24",
        decoys: ["10.0.4.0/24"],
        successMessage: "正解！ 制限区画のサブネット 10.0.9.0/24 を確認した。裏バイト④クリア。",
        successBanner: [
          "[LINK COMPLETE] -------------------------------",
          "  10.0.9.0/24 — outpost-relay経由でのみ到達可能な制限区画",
          "  評価: 内部足場の確保 — 裏バイト④ CLEAR",
          "-------------------------------------------------",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} は制限区画のサブネットと一致しない。ネットワーク構成をもう一度確認せよ。`,
        reward: 900,
        rewardLabel: "裏バイト④報酬(VPN疎通確認)",
        successChat: {
          channelId: "gig-broker",
          text: "10.0.9.0/24、確認しました。ここまで来てもらえるとは思っていませんでした。またすぐ連絡します。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? ネットワーク構成に出てくる制限区画とは違うようです。もう一度見てもらえますか。`,
        }),
        // Gareth chain(v2 docs/13)を1件完遂。ボス3(幾重の永続化)のストーリー版は
        // Phase 5 Step 2+3 で M12 DEFENSE(kind: "defense")へ移した(旧 triggersBoss3 撤去)。
        onCorrect: (gs) => {
          if (gs) recordGarethCompletion(gs);
        },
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
      id: "gig-config-exfil",
      title: "裏バイト⑤: 設定バックアップの持ち出し",
      isGig: true,
      briefing: [
        "outpost-relay (10.0.4.12) のホームディレクトリ内を探索し、制限区画のアカウント情報を割り出せ。",
        "ssh custodian@10.0.9.5 で接続し、設定・証明書・バックアップ一式を確認せよ。",
        "見つけた asset tag を `submit <値>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【続報】監査用スナップショットの回収",
        preview: "制限区画側の構成一式を、監査用スナップショットとしてそのまま回収してほしいです。",
        timestamp: "08/03 15:30",
        displayOrder: 71,
        body: [
          "いつもありがとうございます。",
          "",
          "前回確認してもらった制限区画(10.0.9.0/24)側に、監査用の",
          "構成スナップショットが必要になりました。中の設定・証明書・",
          "バックアップ一式を、そのまま(改変せず)回収してもらえますか。",
          "",
          "アクセスに必要な情報は、前回接続した outpost-relay の",
          "ホームディレクトリのどこかに残っていたはずです。",
          "",
          "回収確認のため、firewall.conf に書かれている asset tag を",
          "報告してください。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "gig-vpn-foothold",
      submit: {
        answer: "TDS-VAULT-0417",
        decoys: ["Archive2019"],
        successMessage: "正解！ asset tag TDS-VAULT-0417 を確認、一式を回収した。裏バイト⑤クリア。",
        successBanner: [
          "[COLLECT COMPLETE] -------------------------------",
          "  TDS-VAULT-0417 — 制限区画の構成一式(configs/certs/backups)",
          "  評価: 監査用スナップショットの回収完了 — 裏バイト⑤ CLEAR",
          "----------------------------------------------------",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} は asset tag と一致しない。設定一式をもう一度確認せよ。`,
        reward: 1200,
        rewardLabel: "裏バイト⑤報酬(構成スナップショットの回収)",
        successChat: {
          channelId: "gig-broker",
          text: "TDS-VAULT-0417、確認しました。中身を崩さず綺麗に回収してもらえて助かります。次もお願いします。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? asset tagが違うようです。設定一式をもう一度見てもらえますか。`,
        }),
      },
    },
    {
      id: "gig-agent-install",
      title: "裏バイト⑥: 監視エージェントの設置",
      isGig: true,
      briefing: [
        "ssh custodian@10.0.9.5 に再接続し、指示に従ってエージェントを常駐化せよ。",
        "発行済みのインストールトークンを `submit <トークン>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【続報】監視エージェントの設置をお願いします",
        preview: "継続監視の軽量エージェントを常駐させたいだけです。アップデートを楽にしたいので。",
        timestamp: "08/04 10:00",
        displayOrder: 72,
        body: [
          "お世話になっています。",
          "",
          "今回は、継続監視の軽量エージェントを常駐させてほしいという",
          "依頼です。アップデートのたびに手動で入れ直すのが面倒なので、",
          "定期的に自動で同期させたいとのことです。",
          "",
          "同じアカウント(custodian@10.0.9.5)で再接続し、",
          "vault/agent-brief.txt の指示に従って crontab 行を作成、",
          "報告してください。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "gig-config-exfil",
      submit: {
        answer: "AGENT-88F1-SYNC",
        decoys: ["TDS-VAULT-0417"],
        successMessage: "正解！ インストールトークン AGENT-88F1-SYNC でエージェントを常駐化した。裏バイト⑥クリア。",
        successBanner: [
          "[INSTALL COMPLETE] ---------------------------------------",
          "  */5 * * * * /usr/local/bin/watch-agent --sync (crontab登録済み)",
          "  評価: 常駐エージェントの設置完了 — 裏バイト⑥ CLEAR",
          "-------------------------------------------------------------",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} はインストールトークンと一致しない。指示をもう一度確認せよ。`,
        reward: 1500,
        rewardLabel: "裏バイト⑥報酬(監視エージェントの設置)",
        successChat: {
          channelId: "gig-broker",
          text: "確認しました、綺麗に入りましたね。最後にもう一件だけお願いがあります。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? 指定の間隔・パスと違うようです。指示をもう一度確認してもらえますか。`,
        }),
      },
    },
    {
      id: "gig-final-handoff",
      title: "裏バイト⑦: 最終依頼、パッケージの統合・受け渡し",
      isGig: true,
      briefing: [
        "ssh custodian@10.0.9.5 に再接続し、案内された記録を確認せよ。",
        "見つけたパッケージコードを `submit <コード>` で報告せよ。",
      ],
      mail: {
        fromName: "メリディアン・リサーチ",
        from: "gigs@meridian-research.biz",
        subject: "【最終確認】契約完了のご案内",
        preview: "集めた一式をまとめて納品してください。これで契約完了、ボーナスも出ます。",
        timestamp: "08/05 11:15",
        displayOrder: 73,
        body: [
          "長らくお世話になりました。",
          "",
          "これまで集めていただいた一式(ネットワーク構成・認証情報・",
          "config・常駐エージェント)を、最後にまとめて納品してほしいです。",
          "これで契約完了となります。ボーナスも出しますので、よろしく",
          "お願いします。",
          "",
          "同じアカウントで再接続し、vault/final-manifest.txt に記載の",
          "パッケージコードを報告してください。",
          "",
          "- メリディアン・リサーチ 仲介担当",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      requiresMissionId: "gig-agent-install",
      submit: {
        answer: "PKG-7734-COMPLETE",
        decoys: ["AGENT-88F1-SYNC", "TDS-VAULT-0417"],
        successMessage: "正解！ 一式を送信した。裏バイト⑦クリア。",
        successBanner: [
          "[HANDOFF COMPLETE] ---------------------------------------",
          "  PKG-7734-COMPLETE — Thornbury Defence Systems 制限ネットワーク一式",
          "  評価: 最終納品完了 — 裏バイト⑦ CLEAR",
          "-------------------------------------------------------------",
        ],
        incorrectMessage: (flag) => `不正解: ${flag} はパッケージコードと一致しない。案内された記録をもう一度確認せよ。`,
        reward: 3000,
        rewardLabel: "裏バイト⑦報酬(最終納品・契約完了ボーナス)",
        successChat: {
          channelId: "gig-broker",
          text: "確認しました。これで契約完了です、お疲れ様でした。またお願いすることがあるかもしれません。",
        },
        incorrectChat: (flag) => ({
          channelId: "gig-broker",
          text: `${flag}? パッケージコードが違うようです。案内された記録をもう一度確認してもらえますか。`,
        }),
        onCorrect: (gameState) => {
          if (!gameState) return;
          // G_KEY(Gareth 最終案件)完遂 = CONTRACTOR route lock(v2 `docs/10` `docs/13`)。
          // この瞬間だけ確定する。以降 AEGIS Final へは進まず、`resolveEnding` が
          // `garethChainStatus === "contractor"` を最優先で拾う。
          // NOTE(Phase 5 Step 2+3, advisor): `requiresMissionId` は単数のため、この G_KEY を
          // 「gig 連鎖の完了」と「K04 完了後」の両方でゲートすることはできない。docs/15 の
          // 「AEGIS Final 直前に配置」は Step 5(G_KEY 作り替え)で配列前提 or 別ゲートとして扱う。
          // 現状は gig 連鎖(gig-agent-install)前提のまま = Ch2 で連鎖を完走すると早期に
          // CONTRACTOR ロックし得るが、これは仮組み段階の既知の妥協。
          lockContractor(gameState);
        },
      },
    },
    {
      // ラスボス戦 = v2 FINAL LOKI'S GAMBIT(`docs/03` `docs/04`)。AEGIS Trust Network
      // 攻撃阻止。BLOCK / TRACE / CONNECT HOST の3帰結(Phase 5 Step 1 で `createAegisFinalScenario`
      // + `routeActions` として実装済み)。CONTRACTOR ロック時は main.ts が Final をスキップして
      // 直接エンディングへ。Phase 5 Step 2+3 で前提を本編スパイン末尾 C04 TEMPORARY ALLIANCE へ。
      id: "final-showdown",
      title: "最終局面",
      kind: "defense",
      briefing: [
        "ここまでの調査・対応がすべて総動員される最終局面。",
        "偽装・重複・多重の永続化——これまで見てきた手口が、まとめて仕掛けられている。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "決着をつける",
        preview: "十分に材料が集まった。ここで決着をつけよう。",
        timestamp: "08/06 09:00",
        displayOrder: 75,
        body: [
          "お疲れ様です。",
          "",
          "これまで積み上げてきた調査結果を、こちらで統合しました。",
          "相手の実像がどうであれ、これ以上長引かせる理由はありません。",
          "",
          "準備が整い次第、決着をつけに行きましょう。",
          "このメールを開けば、そのまま最終局面に入ります。",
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
  ];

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
   * 受注済み・未完了・submit対応の各ミッションから、提出値と一致する解答を持つものを探して完了させる。
   * 呼び出し元(コマンド層)がCHAT通知・報酬振込等の副作用を判断できるよう、対象ミッションを結果に含めて返す。
   */
  submit(flag: string, print: MissionPrintFn, printError: MissionPrintFn): SubmitResult {
    const candidates = this.missions.filter((m) => m.accepted && !m.completed && m.submit);
    if (candidates.length === 0) {
      print("現在submitで解答できるミッションはありません。");
      return { status: "no-active-mission" };
    }
    const match = candidates.find((m) => m.submit!.answer === flag);
    if (match) {
      match.completed = true;
      print(match.submit!.successMessage);
      this.notifyCompleted(match);
      return { status: "correct", mission: match };
    }
    // 複数の未完了submitミッションが同時に進行中の場合、不正解メッセージはmissions配列の
    // 定義順で先に来る方(受注した順とは限らない)を採用する。
    const target = candidates[0];
    printError(target.submit!.incorrectMessage(flag));
    return { status: "incorrect", mission: target };
  }

  /**
   * ミッション2(privilege-escalation)をsudo成功経路で完了させる。
   * 報酬入金・CHAT通知はコマンド層(呼び出し元)が判断できるよう、完了させたミッションを返す。
   * 既に完了済み・未定義なら副作用なしでundefinedを返す(冪等)。
   */
  completeRootEscalation(print: MissionPrintFn): Mission | undefined {
    const mission = this.missions.find((m) => m.id === "privilege-escalation");
    if (!mission || mission.completed) return undefined;
    mission.completed = true;
    print("root権限を奪取した！ ミッション2クリア。");
    this.notifyCompleted(mission);
    return mission;
  }

  /** 防御コンソール等、TERMINAL以外のUIから完了フラグを立てるための汎用メソッド。 */
  markCompleted(missionId: string): void {
    const mission = this.missions.find((m) => m.id === missionId);
    if (!mission || mission.completed) return;
    mission.completed = true;
    this.notifyCompleted(mission);
  }
}
