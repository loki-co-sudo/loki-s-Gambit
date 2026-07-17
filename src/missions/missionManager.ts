export interface MissionMail {
  fromName: string;
  from: string;
  subject: string;
  preview: string;
  timestamp: string;
  body: string[];
}

/** `submit <answer>` で解答するミッションの、正誤判定と演出の設定。 */
export interface MissionSubmitConfig {
  /** 正解として扱う値(完全一致)。 */
  answer: string;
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
  /** 省略時は既存の攻撃/ログ解析ミッション(TERMINAL)。"defense"は防御コンソールを起動する。 */
  kind?: "attack" | "defense";
  /** `submit`コマンドで完了させるミッションの設定。省略時はsubmitでは完了しない(防御・sudo等別経路で完了するミッション)。 */
  submit?: MissionSubmitConfig;
  /** 初心者向けチュートリアル(y/n選択式)をすでに提示したかどうか。ミッション0限定で使用。 */
  tutorialOffered?: boolean;
}

export type MissionPrintFn = (line: string) => void;

export type SubmitStatus = "correct" | "incorrect" | "no-active-mission";

export interface SubmitResult {
  status: SubmitStatus;
  mission?: Mission;
}

export class MissionManager {
  readonly missions: Mission[] = [
    {
      id: "onboarding",
      title: "ミッション0: 初仕事 — オリヴァーの副業サイト",
      briefing: [
        "オリヴァーの練習用サーバー(10.0.2.50)にSSH接続せよ。",
        "ssh user@10.0.2.50 (パスワードはメール本文を参照)。",
        "ls / cd / cat でサーバー内を確認し、気になる設定を見つけたら `submit <値>` で報告せよ。",
      ],
      mail: {
        fromName: "オリヴァー",
        from: "oliver.hart@postbox.example",
        subject: "ちょっと頼みたいことがあるんだけど",
        preview: "久しぶり！ こっちロンドンで副業のサイトを始めようと思っていて、ちょっと見てもらえない？",
        timestamp: "07/10 09:00",
        body: [
          "よう、元気にしてるか？",
          "",
          "実はこっちロンドンで、副業でちょっとしたネット販売を始めようと思っていて、",
          "練習用のサーバーを1台立てたんだ。",
          "",
          "お前、たしかセキュリティの勉強してたよな？ 素人目にもヤバくないか",
          "一回チェックしてもらえたら助かる。壊れても実害はないやつだから、",
          "気軽に触ってみてくれ。",
          "",
          "接続情報:",
          "  ssh user@10.0.2.50",
          "  パスワード: MindTheGap1",
          "",
          "中に設定ファイルを置いてあるから、見て気になるところがあったら",
          "`submit <値>` の形で教えてくれ。",
          "",
          "- オリヴァー",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      tutorialOffered: false,
      submit: {
        answer: "letmein123",
        successMessage: "正解！ 初期設定のままの管理者パスワードを発見した。ミッション0クリア。",
        successBanner: [
          "[CHECK COMPLETE] -----------------------------------",
          "  発見: 管理者パスワードが初期設定のまま(letmein123)",
          "  評価: 基本を押さえた丁寧な確認 — ミッション0 CLEAR",
          "-----------------------------------------------------",
        ],
        incorrectMessage: () => "不正解: config フォルダの中身をもう一度確認せよ。",
        reward: 20,
        rewardLabel: "ミッション0報酬(オリヴァーからのお礼)",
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
        fromName: "社内セキュリティチーム",
        from: "root@corpsec.co.uk",
        subject: "至急: 不正アクセスの調査依頼",
        preview: "サーバーに何者かが侵入した形跡がある。至急調査してほしい。",
        timestamp: "07/12 08:41",
        body: [
          "お疲れ様です。",
          "",
          "昨夜、監視対象のWebサーバーで不審なログイン試行が複数記録されました。",
          "何者かが認証を突破し、内部に侵入した可能性があります。",
          "",
          "端末に接続し、/var/log/auth.log を解析して侵入元のIPアドレスを",
          "特定してください。特定でき次第 submit コマンドで報告をお願いします。",
          "",
          "- 社内セキュリティチーム",
        ],
      },
      accepted: false,
      completed: false,
      read: false,
      submit: {
        answer: "192.168.1.100",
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
        successChat: { channelId: "security-team", text: "IP特定、確認した。お疲れ様、助かった。" },
        incorrectChat: (flag) => ({
          channelId: "security-team",
          text: `おい、さっき送ってきたIP(${flag})は違うぞ。もう一度 auth.log を確認してくれ。慌てて外れを報告されると、こっちの調査も混乱する。`,
        }),
      },
    },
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
        timestamp: "07/12 23:07",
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
        timestamp: "07/13 10:00",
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
    },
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
      return { status: "correct", mission: match };
    }
    // 複数の未完了submitミッションが同時に進行中の場合、不正解メッセージはmissions配列の
    // 定義順で先に来る方(受注した順とは限らない)を採用する。
    const target = candidates[0];
    printError(target.submit!.incorrectMessage(flag));
    return { status: "incorrect", mission: target };
  }

  completeRootEscalation(print: MissionPrintFn): void {
    const mission = this.missions.find((m) => m.id === "privilege-escalation");
    if (!mission || mission.completed) return;
    mission.completed = true;
    print("root権限を奪取した！ ミッション2クリア。");
  }

  /** 防御コンソール等、TERMINAL以外のUIから完了フラグを立てるための汎用メソッド。 */
  markCompleted(missionId: string): void {
    const mission = this.missions.find((m) => m.id === missionId);
    if (mission) mission.completed = true;
  }
}
