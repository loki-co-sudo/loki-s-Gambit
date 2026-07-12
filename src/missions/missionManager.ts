export interface Mission {
  id: string;
  title: string;
  briefing: string[];
  completed: boolean;
}

export type MissionPrintFn = (line?: string) => void;

export class MissionManager {
  readonly missions: Mission[] = [
    {
      id: "log-analysis",
      title: "ミッション1: 不正アクセスの調査",
      briefing: [
        "/var/log/auth.log を解析し、不正アクセス元のIPを特定せよ。",
        "IPを特定したら `submit <IP>` で報告せよ。",
      ],
      completed: false,
    },
    {
      id: "privilege-escalation",
      title: "ミッション2: 特権昇格",
      briefing: [
        "target-server (10.0.2.15) に侵入し、root権限を奪取せよ。",
        "`sudo -l` で実行可能なコマンドを確認し、脆弱な設定を悪用せよ。",
      ],
      completed: false,
    },
  ];

  private readonly correctIp = "192.168.1.100";

  announceAll(print: MissionPrintFn): void {
    print("=== ミッション一覧 ===");
    for (const mission of this.missions) {
      print(`- ${mission.title}`);
      for (const line of mission.briefing) print(`    ${line}`);
    }
    print("");
  }

  submit(flag: string, print: MissionPrintFn): void {
    const mission = this.missions.find((m) => m.id === "log-analysis");
    if (!mission) return;
    if (mission.completed) {
      print("ミッション1はすでにクリア済みです。");
      return;
    }
    if (flag === this.correctIp) {
      mission.completed = true;
      print(`正解！ 不正アクセス元IP ${flag} を特定した。ミッション1クリア。`);
    } else {
      print(`不正解: ${flag} は侵入経路のIPと一致しない。auth.log を再確認せよ。`);
    }
  }

  completeRootEscalation(print: MissionPrintFn): void {
    const mission = this.missions.find((m) => m.id === "privilege-escalation");
    if (!mission || mission.completed) return;
    mission.completed = true;
    print("root権限を奪取した！ ミッション2クリア。");
  }
}
