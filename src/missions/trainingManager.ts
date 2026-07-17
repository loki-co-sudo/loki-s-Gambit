/** TRAININGモードの1ドリル(ツール1本を練習する小さな課題)。ストーリーのMissionとは独立した仕組み。 */
export interface TrainingDrill {
  id: string;
  /** 練習対象のツールコマンド名。 */
  tool: string;
  /** 一覧・詳細で表示するツール名の見出し。 */
  toolLabel: string;
  title: string;
  /** 一覧カードのプレビュー文。 */
  summary: string;
  /** 詳細画面に表示する課題文(複数行)。 */
  briefing: string[];
  /** `report <answer>` で正解として扱う値(完全一致)。 */
  answer: string;
  successMessage: string;
  incorrectMessage: (submitted: string) => string;
  completed: boolean;
}

export class TrainingManager {
  readonly drills: TrainingDrill[] = [
    {
      id: "nmap-basics",
      tool: "nmap",
      toolLabel: "nmap",
      title: "開いているポートを見つけよう",
      summary: "対象ホストをスキャンし、公開されているべきでないサービスを見つける",
      briefing: [
        "対象ホスト training-nmap-01 (10.50.0.11) をスキャンせよ:",
        "  nmap 10.50.0.11",
        "",
        "結果のうち、本来インターネットに公開されているべきでないサービスが",
        "1つ紛れ込んでいる。そのポート番号を report <ポート番号> で報告せよ。",
      ],
      answer: "3306",
      successMessage:
        "正解！ 3306番ポートでMySQLが外部公開されていた。本来は内部ネットワークからのみアクセスできるべき設定ミスだ。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。nmapの出力をもう一度確認せよ。`,
      completed: false,
    },
    {
      id: "gobuster-basics",
      tool: "gobuster",
      toolLabel: "gobuster",
      title: "隠れたディレクトリを見つけよう",
      summary: "Webサーバー上の、どこからもリンクされていない非公開パスを探索する",
      briefing: [
        "対象Webサーバー training-gobuster-01 (10.50.0.22) を探索せよ:",
        "  gobuster dir -u http://10.50.0.22/ -w /usr/share/wordlists/rockyou-mini.txt",
        "",
        "サイトのどこからもリンクされていない、非公開のパスが1つ紛れ込んでいる。",
        "そのパスを report <パス> で報告せよ(先頭の / も含めて報告すること)。",
      ],
      answer: "/backup-2024",
      successMessage: "正解！ /backup-2024 はリンクされていない非公開のバックアップ領域だった。放置は情報漏洩リスクになる。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。gobusterの出力をもう一度確認せよ。`,
      completed: false,
    },
    {
      id: "hydra-basics",
      tool: "hydra",
      toolLabel: "hydra",
      title: "弱いパスワードを見破ろう",
      summary: "辞書攻撃(ブルートフォース)でSSHの弱いパスワードを突破する",
      briefing: [
        "対象ホスト training-hydra-01 (10.50.0.33) のSSHパスワードを、",
        "辞書攻撃で突破せよ:",
        "  hydra -l trainee -P /usr/share/wordlists/rockyou-mini.txt ssh://10.50.0.33",
        "",
        "発見したパスワードを report <パスワード> で報告せよ。",
      ],
      answer: "qwerty123",
      successMessage: "正解！ qwerty123 は辞書に載っている典型的な弱いパスワードだった。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。hydraの出力をもう一度確認せよ。`,
      completed: false,
    },
  ];
}
