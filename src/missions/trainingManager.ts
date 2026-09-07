/** TRAININGモードの1ドリル(ツール1本を練習する小さな課題)。ストーリーのMissionとは独立した仕組み。 */
export interface TrainingDrill {
  id: string;
  /** 練習対象のツールコマンド名。 */
  tool: string;
  /** 一覧・詳細で表示するツール名の見出し。 */
  toolLabel: string;
  /** 同じツール内の難易度段階(1=完全初心者向け、2=中級、3=終盤級)。 */
  tier: 1 | 2 | 3;
  /** パネルに表示する段階ラベル。 */
  tierLabel: string;
  title: string;
  /** 一覧カードのプレビュー文。 */
  summary: string;
  /** 詳細画面のヒーローヘッダーに大きく表示する、ツールを象徴する絵文字アイコン。 */
  icon: string;
  /** 概念解説(tier1のみ、完全初心者向けにくどいくらい丁寧に)。tier2以降は省略。 */
  explanation?: string[];
  /** 「どれが正解か」を判断するための一般化された視点(tier1のみ)。個別の答え(ポート番号等)には
   *  触れず原則だけを示す(このtierの答えを名指しせず、他tierの答えのネタバレも避けるため)。 */
  decisionCriteria?: { safeLabel: string; safeDesc: string; riskyLabel: string; riskyDesc: string };
  /** 実際に打つべきコマンド。詳細画面ではコードブロックとして強調表示する。 */
  syntax: string;
  /** 課題の具体的な指示(複数行)。 */
  objective: string[];
  /** `report <answer>` で正解として扱う値(完全一致)。 */
  answer: string;
  successMessage: string;
  incorrectMessage: (submitted: string) => string;
  completed: boolean;
}

export class TrainingManager {
  readonly drills: TrainingDrill[] = [
    // ============================== nmap ==============================
    {
      id: "nmap-1",
      tool: "nmap",
      toolLabel: "nmap",
      tier: 1,
      tierLabel: "No.1",
      title: "開いているポートを見つけよう",
      summary: "完全初心者向け: nmapとは何か、ポートとは何かから丁寧に解説",
      icon: "📡",
      explanation: [
        "nmapは「ポートスキャナ」と呼ばれるツールで、対象のコンピュータ(サーバー)が",
        "外部との通信にどの「ポート」を使っているかを調べることができます。",
        "",
        "「ポート」とは、コンピュータが外部とやり取りするための窓口の番号のようなものです。",
        "例えばWebサイトを表示するサービスは80番、SSH接続を受け付けるサービスは22番、",
        "というように、サービスごとに主に使われるポート番号がだいたい決まっています。",
        "あるポートが「開いている(open)」ということは、そのポート番号に対応するサービスが",
        "実際に動いていて、外部からの接続を受け付けている状態を意味します。",
        "",
        "セキュリティ診断では、対象のサーバーにまずnmapを実行し、",
        "「本来公開されているべきでないサービスまで外部に晒されていないか」を確認するのが",
        "最初の一歩になります。",
        "",
        "実行すると、次のような表が表示されます:",
        "  PORT     STATE SERVICE",
        "  22/tcp   open  ssh",
        "  80/tcp   open  http",
        "PORTがポート番号、STATEが状態(openなら開いている)、SERVICEがそのポートで",
        "動いていると推定されるサービス名です。",
      ],
      syntax: "nmap 10.50.0.11",
      objective: [
        "対象ホスト training-nmap-01 (10.50.0.11) をスキャンせよ。",
        "",
        "結果のうち、本来インターネットに公開されているべきでないサービスが",
        "1つ紛れ込んでいる。そのポート番号を report <ポート番号> で報告せよ。",
      ],
      decisionCriteria: {
        safeLabel: "外部の利用者向けに作られたサービス",
        safeDesc: "Webサーバー(80番)やSSH(22番)のように、外部から接続されることを前提に安全対策が施されている。",
        riskyLabel: "社内専用のはずのサービス",
        riskyDesc: "本来は社内のアプリケーションからだけ使われる想定のサービス。外部に開いていると、認証が甘く突破されやすい。",
      },
      answer: "3306",
      successMessage:
        "正解！ 3306番ポートでMySQLが外部公開されていた。本来は内部ネットワークからのみアクセスできるべき設定ミスだ。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。nmapの出力をもう一度確認せよ。`,
      completed: false,
    },
    {
      id: "nmap-2",
      tool: "nmap",
      toolLabel: "nmap",
      tier: 2,
      tierLabel: "No.2",
      title: "紛れ込んだ管理用サービスを見つけよう",
      summary: "中級: ポート数が増える。公開されているべきでない管理用サービスを1つ特定する",
      icon: "📡",
      syntax: "nmap 10.50.0.12",
      objective: [
        "対象ホスト training-nmap-02 (10.50.0.12) をスキャンせよ。",
        "",
        "本来は社内からのみアクセスできるべき、認証なしで使える管理用データストアの",
        "ポート番号を特定して report <ポート番号> で報告せよ。",
        "Webサーバーやメールサーバーのような「外部公開が前提のサービス」は対象外だ。",
      ],
      answer: "6379",
      successMessage: "正解！ 6379番ポートのRedis(インメモリデータストア)が認証なしで外部公開されていた。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。外部公開が前提のサービスと、そうでないものを区別せよ。`,
      completed: false,
    },
    {
      id: "nmap-3",
      tool: "nmap",
      toolLabel: "nmap",
      tier: 3,
      tierLabel: "No.3",
      title: "偵察: 紛れ込んだ社内向けサービス",
      summary: "終盤級: 多数のポートの中から、設定ミスで公開された1つを見抜く",
      icon: "📡",
      syntax: "nmap 10.50.0.13",
      objective: [
        "対象ホスト training-nmap-03 (10.50.0.13) を偵察せよ。",
        "",
        "設定ミスにより、本来インターネットから到達可能であってはならない",
        "社内向けの検索/監視系サービスが1つ紛れ込んでいる。該当ポートを特定し",
        "report <ポート番号> で報告せよ。",
      ],
      answer: "9200",
      successMessage:
        "正解！ 9200番ポートのElasticsearchが認証なしで公開されていた。実際の侵害事例でも頻出する典型的な設定ミスだ。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。もう一度出力を精査せよ。`,
      completed: false,
    },

    // ============================== gobuster ==============================
    {
      id: "gobuster-1",
      tool: "gobuster",
      toolLabel: "gobuster",
      tier: 1,
      tierLabel: "No.1",
      title: "隠れたディレクトリを見つけよう",
      summary: "完全初心者向け: gobusterとは何か、wordlistとは何かから丁寧に解説",
      icon: "🗂️",
      explanation: [
        "gobusterは、Webサーバー上に存在するけれど、サイトのどこからもリンクされていない",
        "「隠れたページ・フォルダ」を見つけ出すためのツールです。この作業は俗に",
        "「ディレクトリ探索(dirbusting)」と呼ばれます。",
        "",
        "リンクされていないページは、普通にサイトを見て回っても絶対に見つかりません。",
        "そこでgobusterは、「よくありそうなパス名」を大量に集めたリスト",
        "(これを wordlist と呼びます)を使い、そこに書かれた名前を片っ端から実際に",
        "URLとしてアクセスしてみて、存在するかどうかを1つずつ確認していきます。",
        "",
        "結果には「ステータスコード」という3桁の数字が付きます。主なものは:",
        "  200 … そのページが実際に存在する",
        "  301 … 別の場所へ転送される(フォルダとしては存在する)",
        "  403 … 存在はするが、アクセスが拒否されている",
      ],
      syntax: "gobuster dir -u http://10.50.0.22/ -w /usr/share/wordlists/common.txt",
      objective: [
        "対象Webサーバー training-gobuster-01 (10.50.0.22) を探索せよ。",
        "",
        "サイトのどこからもリンクされていない、非公開のパスが1つ紛れ込んでいる。",
        "そのパスを report <パス> で報告せよ(先頭の / も含めて報告すること)。",
      ],
      decisionCriteria: {
        safeLabel: "サイトからリンクされている正規のページ",
        safeDesc: "トップページやメニューから辿れる、公開されて当然のページ。",
        riskyLabel: "どこからもリンクされていないページ",
        riskyDesc: "URLを知っている人だけがアクセスできる「隠れた」ページ。バックアップや管理用に作ったまま消し忘れていることが多い。",
      },
      answer: "/backup-2024",
      successMessage: "正解！ /backup-2024 はリンクされていない非公開のバックアップ領域だった。放置は情報漏洩リスクになる。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。gobusterの出力をもう一度確認せよ。`,
      completed: false,
    },
    {
      id: "gobuster-2",
      tool: "gobuster",
      toolLabel: "gobuster",
      tier: 2,
      tierLabel: "No.2",
      title: "紛れ込んだ非公開パスを見分けよう",
      summary: "中級: パス数が増える。それらしい200系の中から本物の非公開領域を見抜く",
      icon: "🗂️",
      syntax: "gobuster dir -u http://10.50.0.23/ -w /usr/share/wordlists/common.txt",
      objective: [
        "対象Webサーバー training-gobuster-02 (10.50.0.23) を探索せよ。",
        "",
        "今回は200(存在する)を返すパスが複数見つかるはずだ。その中から、",
        "名前に日付や「backup」を含むような、明らかに削除し忘れの非公開領域を",
        "1つ特定し report <パス> で報告せよ。/old-site のような単なる旧コンテンツは",
        "該当しない。",
      ],
      answer: "/internal-backup-2025",
      successMessage: "正解！ /internal-backup-2025 は削除し忘れの内部バックアップ領域だった。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。単なる旧コンテンツと、削除し忘れの機密領域を見分けよ。`,
      completed: false,
    },
    {
      id: "gobuster-3",
      tool: "gobuster",
      toolLabel: "gobuster",
      tier: 3,
      tierLabel: "No.3",
      title: "偵察: 露出したバージョン管理ディレクトリ",
      summary: "終盤級: 多数のデコイの中から、実際の侵害事例でも頻出する致命的な露出を見抜く",
      icon: "🗂️",
      syntax: "gobuster dir -u http://10.50.0.24/ -w /usr/share/wordlists/common.txt",
      objective: [
        "対象Webサーバー training-gobuster-03 (10.50.0.24) を探索せよ。",
        "",
        "403(アクセス拒否)を返すパスがいくつかあるが、それらは単に管理者が",
        "アクセス制限をかけているだけで、今回の狙いではない。200を返すパスの中から、",
        "ソースコードの変更履歴を丸ごと外部に晒してしまっている、致命的な設定ミスを",
        "1つ特定し report <パス> で報告せよ。",
      ],
      answer: "/.git",
      successMessage:
        "正解！ /.git が公開されていた。Gitの変更履歴一式が丸見えになっており、過去のコミットからソースコードや認証情報が復元できてしまう典型的な致命傷だ。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。403のデコイに惑わされず、200を返すパスを精査せよ。`,
      completed: false,
    },

    // ============================== hydra ==============================
    {
      id: "hydra-1",
      tool: "hydra",
      toolLabel: "hydra",
      tier: 1,
      tierLabel: "No.1",
      title: "弱いパスワードを見破ろう",
      summary: "完全初心者向け: 辞書攻撃(ブルートフォース)とは何かから丁寧に解説",
      icon: "🔓",
      explanation: [
        "hydraは、あらかじめ用意した「よくあるパスワードのリスト」を使い、",
        "1つずつ順番にログインを試していくツールです。この手法は",
        "「辞書攻撃」または「ブルートフォース(総当たり)攻撃」と呼ばれます。",
        "利用者が推測されやすい弱いパスワードを設定していると、この方法で",
        "簡単に突破されてしまいます。",
        "",
        "実行すると、[ATTEMPT]という行が1回の試行ごとに1行ずつ表示されます。",
        "パスワードが一致すると、ログイン成功のメッセージが表示されてそこで停止します。",
      ],
      syntax: "hydra -l trainee -P /usr/share/wordlists/rockyou-mini.txt ssh://10.50.0.33",
      objective: [
        "対象ホスト training-hydra-01 (10.50.0.33) のSSHパスワードを、",
        "辞書攻撃で突破せよ。",
        "",
        "発見したパスワードを report <パスワード> で報告せよ。",
      ],
      answer: "qwerty123",
      successMessage: "正解！ qwerty123 は辞書に載っている典型的な弱いパスワードだった。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。hydraの出力をもう一度確認せよ。`,
      completed: false,
    },
    {
      id: "hydra-2",
      tool: "hydra",
      toolLabel: "hydra",
      tier: 2,
      tierLabel: "No.2",
      title: "より大きな辞書で突破しよう",
      summary: "中級: wordlistが増量。より長い試行を辛抱強く見守る",
      icon: "🔓",
      syntax: "hydra -l trainee -P /usr/share/wordlists/wordlist-medium.txt ssh://10.50.0.34",
      objective: [
        "対象ホスト training-hydra-02 (10.50.0.34) のSSHパスワードを、",
        "少し大きめの辞書で突破せよ。",
        "",
        "発見したパスワードを report <パスワード> で報告せよ。",
      ],
      answer: "trustno1",
      successMessage: "正解！ trustno1 も定番の弱いパスワードの一つだ。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。もう一度試行結果を確認せよ。`,
      completed: false,
    },
    {
      id: "hydra-3",
      tool: "hydra",
      toolLabel: "hydra",
      tier: 3,
      tierLabel: "No.3",
      title: "実戦: 大規模辞書によるブルートフォース",
      summary: "終盤級: 大きなwordlistを最後まで走らせる、実戦さながらの根気を試す課題",
      icon: "🔓",
      syntax: "hydra -l trainee -P /usr/share/wordlists/wordlist-large.txt ssh://10.50.0.35",
      objective: [
        "対象ホスト training-hydra-03 (10.50.0.35) のSSHパスワードを突破せよ。",
        "",
        "今回は試行数が多く、突破までにこれまでより時間がかかる。焦らず出力を",
        "見届け、発見したパスワードを report <パスワード> で報告せよ。",
      ],
      answer: "winter2025",
      successMessage: "正解！ winter2025 を発見した。大規模な辞書でも根気強く見届ければ突破できる。",
      incorrectMessage: (v) => `不正解: ${v} は該当しない。出力を最後まで確認せよ。`,
      completed: false,
    },
  ];

  /**
   * tier1は常に解放。tier2以降は、同じツールの1つ前のtierをクリアしていないと挑戦できない
   * (「少し難易度を上げたミッションを段階的に配置する」という設計のため)。
   */
  isUnlocked(drill: TrainingDrill): boolean {
    if (drill.tier === 1) return true;
    const previous = this.drills.find((d) => d.tool === drill.tool && d.tier === drill.tier - 1);
    return previous?.completed ?? false;
  }

  /** セーブ用: クリア済みドリルの id 一覧(`docs/15` item 11)。 */
  snapshotCompleted(): string[] {
    return this.drills.filter((d) => d.completed).map((d) => d.id);
  }

  /** セーブから復元する(副作用なし)。 */
  restoreCompleted(ids: string[]): void {
    const done = new Set(ids);
    for (const d of this.drills) d.completed = done.has(d.id);
  }
}
