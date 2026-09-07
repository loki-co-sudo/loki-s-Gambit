export interface NewsArticle {
  id: string;
  headline: string;
  category: string;
  timestamp: string;
  body: string[];
}

/**
 * デスクトップのNEWS。
 *
 * NEWSの主目的は「主人公の外でも世界が動いている」ことを見せること。
 * 主人公の現在のミッションやLokiを先回りして解説する記事を常設しない。
 * SECURITYだけに偏らせず、ロンドンの日常・社会・文化・経済を混ぜる。
 */
export class NewsManager {
  readonly articles: NewsArticle[] = [
    {
      id: "rail-signal-fault",
      headline: "信号設備の不具合で一部列車に遅れ 夕方まで影響の見込み",
      category: "LONDON",
      timestamp: "07/13 07:20",
      body: [
        "ロンドン南部の信号設備で今朝不具合が発生し、一部路線で遅れと運休が出ている。",
        "運行会社は復旧作業を進めているが、夕方のラッシュ時間帯まで影響が残る可能性があるとしている。",
      ],
    },
    {
      id: "ransomware-wave",
      headline: "中小企業へのランサムウェア被害増加 古いVPN機器狙う例も",
      category: "SECURITY",
      timestamp: "07/12 21:30",
      body: [
        "英国内の中小企業を狙ったランサムウェア被害が今月に入り増えている。",
        "複数の事案で、更新されていないVPN機器や再利用された認証情報が侵入経路として確認された。",
        "",
        "当局は基本的な更新と多要素認証の確認を呼びかけている。",
      ],
    },
    {
      id: "local-weather",
      headline: "週末のロンドンは雨 土曜夜に強まる見込み",
      category: "WEATHER",
      timestamp: "07/12 18:00",
      body: [
        "週末にかけてロンドンと周辺地域では断続的に雨が降る見込み。",
        "土曜夜は一時的に雨脚が強まる可能性がある。日曜午後には次第に弱まる予報。",
      ],
    },
    {
      id: "cinema-reopens",
      headline: "閉館から8年、サウスロンドンの小劇場が映画館として再開へ",
      category: "CULTURE",
      timestamp: "07/12 16:40",
      body: [
        "長く空き店舗になっていた小劇場が、地域運営の映画館として秋に再開する。",
        "運営団体は旧設備の一部を残し、独立系作品や旧作の上映にも使う予定だという。",
      ],
    },
    {
      id: "retro-game-rerelease",
      headline: "90年代のアクションRPG、リマスター版を今冬発売",
      category: "ENTERTAINMENT",
      timestamp: "07/12 15:12",
      body: [
        "90年代に発売されたアクションRPGのリマスター版が今冬発売される。",
        "映像と音響を更新する一方、ゲームバランスには大きく手を入れない方針。",
      ],
    },
    {
      id: "hospital-it-delay",
      headline: "地域病院で予約システム障害 紙での受付に切り替え",
      category: "LOCAL",
      timestamp: "07/12 12:25",
      body: [
        "ロンドン北部の地域病院で予約管理システムに障害が発生し、一部の外来受付に遅れが出た。",
        "病院は紙での受付に切り替え、救急診療への影響はないとしている。原因は調査中。",
      ],
    },
    {
      id: "freelance-market",
      headline: "短期IT契約の単価、分野ごとの差広がる",
      category: "BUSINESS",
      timestamp: "07/12 09:45",
      body: [
        "英国の短期IT契約市場では、クラウド移行やセキュリティ対応など一部分野で人材不足が続いている。",
        "一方、景気見通しの不透明さから新規契約を短期化する企業も増えている。",
      ],
    },
    {
      id: "fox-station",
      headline: "駅ホームにキツネ現る 駅員が一時立ち入りを誘導",
      category: "LONDON",
      timestamp: "07/11 23:18",
      body: [
        "ロンドン西部の駅で昨夜、ホーム上を歩くキツネが目撃された。",
        "駅員が利用客を別の出入口へ誘導したあと、キツネは線路脇から姿を消した。列車への影響はなかった。",
      ],
    },
  ];

  /** 構築時点で常設の記事 id(セーブ対象は「あとから追加された記事」だけ)。 */
  private readonly seedIds = new Set(this.articles.map((a) => a.id));

  /** 進行に応じて記事を1本増やす(例: Gareth 逮捕、`docs/13`)。id 重複は無視。新しい記事は先頭へ。 */
  addArticle(article: NewsArticle): void {
    if (this.articles.some((a) => a.id === article.id)) return;
    this.articles.unshift(article);
  }

  /** セーブ用: あとから追加された記事だけ(常設記事は静的定義側が持つ、`docs/15` item 11)。 */
  snapshot(): NewsArticle[] {
    return this.articles.filter((a) => !this.seedIds.has(a.id)).map((a) => ({ ...a, body: [...a.body] }));
  }

  /** セーブから復元する。副作用なし。常設記事の順序・内容はそのまま、追加記事だけ先頭へ戻す。 */
  restore(added: NewsArticle[]): void {
    for (const a of this.articles.slice()) {
      if (!this.seedIds.has(a.id)) this.articles.splice(this.articles.indexOf(a), 1);
    }
    for (const a of [...added].reverse()) this.addArticle({ ...a, body: [...a.body] });
  }
}
