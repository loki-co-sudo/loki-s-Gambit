export interface MissionMail {
  fromName: string;
  from: string;
  subject: string;
  preview: string;
  timestamp: string;
  body: string[];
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
}

export type MissionPrintFn = (line: string) => void;

export class MissionManager {
  readonly missions: Mission[] = [
    {
      id: "log-analysis",
      title: "ミッション1: 不正アクセスの調査",
      briefing: [
        "/var/log/auth.log を解析し、不正アクセス元のIPを特定せよ。",
        "IPを特定したら `submit <IP>` で報告せよ。",
      ],
      mail: {
        fromName: "社内セキュリティチーム",
        from: "root@corp-sec.local",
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
        from: "root@corp-sec.local",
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

  private readonly correctIp = "192.168.1.100";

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

  /** 呼び出し元(コマンド層)がチャットへの通知等、副作用を判断できるよう結果を返す。 */
  submit(flag: string, print: MissionPrintFn, printError: MissionPrintFn): "correct" | "incorrect" | "already-completed" {
    const mission = this.missions.find((m) => m.id === "log-analysis");
    if (!mission || mission.completed) {
      print("ミッション1はすでにクリア済みです。");
      return "already-completed";
    }
    if (flag === this.correctIp) {
      mission.completed = true;
      print(`正解！ 不正アクセス元IP ${flag} を特定した。ミッション1クリア。`);
      return "correct";
    }
    printError(`不正解: ${flag} は侵入経路のIPと一致しない。auth.log を再確認せよ。`);
    return "incorrect";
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
