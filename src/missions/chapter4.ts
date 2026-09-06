import type { Mission } from "./missionManager";

/**
 * Chapter 4 HUNTER の本編ミッション本実装。
 *
 * M10 MALWARE TRACE(Phase 5 Step 5 unit 7):
 * - 仮ミッション `m10-malware-trace`(`terminalPlaceholder`)を差し替え。依頼者は
 *   社内セキュリティチーム(K01 → M08 → K02 → M10 の一本線。Owen は C02 で初登場)。
 * - 目的(submit): M08 で封じ込めた検体 `systemd-resolveu` の**ローダー系統**を特定する。
 *   新規ホスト `corpsec-lab` (10.0.2.21、`src/fs/corpsecLab.ts`)で
 *   `/srv/samples/INC-2026-014/report.txt` を読むと `hollowrun` 系(corpsec が「ロキ」として追う系統)。
 *   `emberjack` / `nullforge` は候補に挙がったが不一致。
 * - **Successor 必須Trace の観測点を初めて置く unit**(`docs/05` Fingerprint、
 *   `src/state/successorTrace.ts` / `docs/15` T3)。同じ `report.txt`(On-path。submit の
 *   ために必ず読む)の本文中に「終了時、消去済みログ枠へ `keep-reversible` を書き込む」という
 *   攻撃者の後始末の癖がある。読むと Insight が出る(観測)が、`trace keep-reversible` を
 *   打つまで `successorTrace.fingerprint` は立たない(記録)。
 *   - briefing では `trace` に触れない。Insight(「この後始末の仕方——corpsec の三件と、
 *     同じ手だ。」)を手がかりに、プレイヤーが自分で控えるかどうか(= 目的外の自律行動)。
 *   - Normal ルートでは不要。トレース要素が揃うと AEGIS Final で TRACE を選べる。
 * - Hidden マーカー(RESIDUAL 等)は Ch4・ショック前なので置かない(`docs/15` T3)。
 *
 * C02 OWEN SHAW(Phase 5 Step 5 unit 8):
 * - 仮ミッション `c02-owen-shaw`(`terminalPlaceholder`)を差し替え。**Owen Shaw の初登場**
 *   (`docs/14_Character_Bible/04_Detective_Owen_Shaw.md`)。C スロットは C01(`shadow-contact`)と
 *   同じく、会話を小さな実調査に畳んで prerequisite ノードにする(`docs/15` :316 の方針)。
 * - Owen の接点は corpsec 経由(M10 の解析報告が Met に上がり、報告書に主人公の名前がある)。
 *   Nadia / dropzone の件には触れない = それは K03 / C04 の材料(4.6 / 4.12)。疑いは
 *   台詞の cadence(事実確認をくどく重ねる)に留め、明言しない。「そのやり方を、どこで
 *   覚えた?」は K03 に取っておく。
 * - 目的(submit): Owen の behavioral-fingerprint 作業セット(`met-case-share` 10.0.3.10、
 *   `src/fs/metCaseShare.ts`、`/srv/cases/OP-*.md` 4件)を読み、「入ったあとの行動」が
 *   他3件と違う1件 = OP-MAGPIE(金銭目的の別事案)を特定する。K02 の反転
 *   (K02: 共通する3件を探す / C02: 浮く1件を探す)。デコイは残り3件。
 * - 報酬なし(`reward: 0`)。Owen は協力者を買収しない(4.9)。`mission.ts` は
 *   `reward > 0` のときだけ BANK 行を出すので `[BANK] +£0` は出ない。
 * - Successor Trace / Hidden の観測点は C02 には置かない(`docs/15` T3: Infrastructure →
 *   M11、Timing Pattern → K03 以降)。Owen の資料も malware 文字列・IP・relay 構造は
 *   持たない(記述であって marker ではない)。
 *
 * M11 CAT AND MOUSE(Phase 5 Step 5 unit 9):
 * - 仮ミッション `m11-cat-and-mouse`(`terminalPlaceholder`)を差し替え。依頼者は
 *   社内セキュリティチーム(K01 → M08 → K02 → M10 → M11 の一本線。Owen の追及は K03)。
 * - 目的(submit): 先の解析で系統を特定した検体の C2 を受動観測したデータを読み、
 *   出口 IP は観測窓ごとに総入れ替えされるのに、4窓すべてで不変だった中継点を1つ特定する。
 *   新規ホスト `corpsec-netint` (10.0.2.22、`src/fs/corpsecNetint.ts`)で
 *   `/srv/netint/loki/relay-path.md` を読むと、不変の中継点 = corpsec 台帳名 `greyferry`。
 *   デコイは観測窓ごとの出口 IP(`docs/05` Infrastructure「exit IP だけでは不十分」)。
 * - **Successor 必須Trace の Infrastructure 観測点**(`docs/05` / `docs/15` T3。2つ目の要素。
 *   unit 7 の「観測 → `trace` で記録」メカニクスをそのまま踏襲)。同じ `relay-path.md`
 *   (On-path。submit のために必ず読む)の「特記(経路の癖)」節に、出口を組み直しても
 *   最後から2番目だけ使い回されている、と書いてあり、corpsec がそれを `static-second-hop`
 *   として台帳化している。読むと Insight が出る(観測)が、`trace static-second-hop` を
 *   打つまで `successorTrace.infrastructure` は立たない(記録)。
 *   - briefing では `trace` に触れない。Insight(「出口は毎回入れ替わってる。なのに、
 *     その一つ手前がずっと動いてない。」)を手がかりに、プレイヤーが自分で控えるかどうか。
 * - submit 解答 `greyferry` と Trace トークン `static-second-hop` は別物(unit 7 のルール)。
 *   両者・および他ミッションの解答/decoy と部分文字列衝突なし(両方向)。
 * - Hidden マーカー(RESIDUAL 等)は Ch4・ショック前なので置かない(`docs/15` T3)。
 *
 * K03 OLD HABITS(Phase 5 Step 5 unit 10):
 * - 仮ミッション `k03-old-habits`(`terminalPlaceholder`)を差し替え。依頼者は **Owen Shaw**
 *   (C02 の「また連絡する」を回収。`docs/14` 4.6 の K03「そのやり方を、どこで覚えた?」を
 *   verbatim で出す unit)。
 * - 目的(submit): 新規ホスト `met-timeline` (10.0.3.11、`src/fs/metTimeline.ts`)で、
 *   4事案のセッション開始時刻を「その事案の中継チェーンが初出した時刻」からの経過へ正規化し、
 *   中継の組み替えを跨いで崩れないパターンの追跡符牒 `nightjar` を報告する(`docs/05`
 *   Timing / Routing Pattern「relay 変更を跨ぐ相関パターン」)。デコイは Met が棄却した
 *   仮説 `kingfisher` / `redwing` と、壁時計の時刻そのもの `0314`。
 * - **Successor 必須Trace の Timing Pattern 観測点**(`docs/05` の3件目、`docs/15` T3。
 *   unit 7 / unit 9 の「観測 → `trace` で記録」メカニクスを踏襲)。同じ `alignment.md`
 *   (On-path)の「特記」節に、この位相固定が2023年以降の複数回の中継組み替えを跨いでも
 *   変わっていない、と書いてあり、Met が `phase-locked` として符牒化している。読むと
 *   Insight(「壁の時計じゃない。回線を替えた——その瞬間から数えると、いつも同じ間隔だ。」)
 *   が出る(観測)が、`trace phase-locked` を打つまで `successorTrace.timingPattern` は
 *   立たない(記録)。submit 解答 `nightjar` と Trace トークン `phase-locked` は別物。
 * - **報酬なし**(`reward: 0`)。Owen は協力者を買収しない(`docs/14` 4.9。C02 と同じ)。
 *   Nadia への `successChatExtra` も付けない(K03 の payload は Owen の verbatim 質問。
 *   2連続の Nadia side-comment は 5.18)。Owen–Nadia friction は C04 に固有の置き場がある。
 * - Owen の successChat は疑いと証拠を分ける(`docs/14` 4.6 / 4.12): 分析が正しいことを
 *   認めた上で「そのやり方を、どこで覚えた?」を一度だけ。断定・立件はしない。
 */

const M10_MALWARE_TRACE: Mission = {
  id: "m10-malware-trace",
  title: "検体の系統特定: 「ロキ」との接点",
  briefing: [
    "corpsec のマルウェア解析ホスト corpsec-lab (10.0.2.21) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/samples/INC-2026-014/ の検体・抽出物・所見(report.txt)を確認せよ(cat / grep が使える)。",
    "所見をもとに、この検体のローダー系統名を `submit <系統名>` で報告せよ(例: submit hollowrun)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "監視サーバーの検体を解析に回した — 系統をはっきりさせたい",
    preview: "l0k1 の照合を受けて、監視サーバーで拾った検体をもう一度解析へ。ローダーの系統を特定してほしい。",
    timestamp: "07/22 09:00",
    displayOrder: 40,
    body: [
      "お疲れ様です。",
      "",
      "先日の l0k1 の照合を受けて、監視サーバーで拾った検体",
      "(systemd-resolveu)をもう一度、解析用のサンドボックスに回した。",
      "抽出済みの文字列・設定と、担当者の所見をまとめてある。",
      "",
      "確認してほしいのは1点。この検体のローダーがどの系統のものか。",
      "所見(report.txt)に候補と突き合わせの結果が書いてあるので、",
      "系統名を submit で報告してくれ。",
      "",
      "アクセスは corpsec-lab (10.0.2.21)。",
      "ssh analyst@10.0.2.21 (パスワード: Corpsec-Lab-2026)。",
      "読み取りだけにしてくれ。検体の実行はこのホストからはしないこと。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "k02-loki",
  submit: {
    answer: "hollowrun",
    decoys: ["emberjack", "nullforge"],
    successMessage:
      "報告を受理。検体は hollowrun 系ローダーと特定。",
    successBanner: [
      "finding : C2 プロトコル・インポート表・文字列が hollowrun の既知検体と一致(emberjack / nullforge は不一致)",
      "note    : 終了時の後始末マーカーは 2023 年以降の複数事案と同一 — 運用者の手癖",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase();
      if (p === "emberjack" || p === "nullforge") {
        return `不正解: ${flag} は report.txt で「不一致」と結論されている候補だ。突き合わせの結果をもう一度読め。`;
      }
      return "不正解: /srv/samples/INC-2026-014/report.txt の「系統の特定」節を読み、突き合わせで一致した系統名を submit せよ。";
    },
    reward: 400,
    rewardLabel: "系統特定報酬(監視サーバー検体の解析)",
    successChat: {
      channelId: "security-team",
      text: "hollowrun 系か。……あの監視サーバーの件と、ここ数年の事案が同じ系統で繋がったことになる。こちらは「ロキ」の線として本格的に追う。次も頼む。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag}? それは所見で外している候補だ。report.txt の突き合わせをもう一度確認してくれ。`,
    }),
  },
};

const C02_OWEN_SHAW: Mission = {
  id: "c02-owen-shaw",
  title: "事案要約の照合: 筋の違う1件",
  briefing: [
    "ロンドン警視庁の Owen Shaw から事案照合の依頼。met-case-share (10.0.3.10) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/cases/ の OP-*.md 4件を読め(cat / grep が使える)。",
    "侵入経路ではなく「侵入後の行動」を見比べよ。持ち出したもの・原状回復の有無・声明の有無で、1件だけ筋が違う。",
    "その事案コードを `submit <コード>` で報告せよ(コードは OP-HERON の形式。大文字のまま)。",
  ],
  mail: {
    fromName: "Owen Shaw",
    from: "o.shaw@met-cyber.example",
    subject: "corpsec 経由で名前を見た — 事案を1件見てほしい",
    preview: "ロンドン警視庁の Owen Shaw。hollowrun の解析報告に君の名前があった。うちの照合リストに筋の違う1件が混ざっている。",
    timestamp: "07/23 09:00",
    displayOrder: 41,
    body: [
      "はじめまして。ロンドン警視庁サイバー犯罪捜査班の Owen Shaw。",
      "",
      "corpsec が hollowrun 系ローダーの検体を「ロキ」の線として",
      "こちらへ上げてきた。その解析報告に君の名前があった。",
      "内容は妥当だった。それで一つ、外の目で見てほしいものがある。",
      "",
      "うちで長く、複数の侵入事件を一人の行為者(内部では「ロキ」と呼んでいる)",
      "の一連として照合している。その作業用の要約を4件、匿名化して置いた。",
      "",
      "みんな『どうやって入ったか』を見る。俺が知りたいのは、",
      "入ったあと何をしたか、だ。持ち出したもの、元に戻したかどうか、",
      "何を残していったか。——その観点で、4件のうち1件だけ筋が違う。",
      "どれか、submit で教えてほしい。",
      "",
      "アクセスは met-case-share (10.0.3.10)。",
      "ssh guest@10.0.3.10 (パスワード: Met-CaseShare-2026)。読み取り専用だ。",
      "",
      "- O. Shaw",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m10-malware-trace",
  submit: {
    answer: "OP-MAGPIE",
    decoys: ["OP-HERON", "OP-LAPWING", "OP-KESTREL"],
    successMessage:
      "報告を受理。OP-MAGPIE のみ侵入後の行動が異なる(全件持ち出し・闇市場流通・ログ破壊・声明なし)。",
    successBanner: [
      "outlier : OP-MAGPIE — 全件持ち出し → 闇市場流通、ログ破壊、声明なし(動機は金銭)",
      "basis   : 侵入後の行動。他3件は説明責任に関わる文書のみ持ち出し・原状復帰・声明を残置",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toUpperCase().replace(/^OP[-\s]?/, "OP-");
      if (p === "OP-MAGPIE") {
        return "惜しい: 事案コードは大文字のまま提出せよ(submit OP-MAGPIE)。";
      }
      if (p === "OP-HERON" || p === "OP-LAPWING" || p === "OP-KESTREL") {
        return `不正解: ${flag} は他の2件と筋が合う — 持ち出しは説明責任に関わる文書だけ、システムは原状復帰、短い声明を残置。筋が違う1件を探せ。`;
      }
      return "不正解: /srv/cases/ の OP-*.md 4件を、侵入後の行動(持ち出し・原状回復・声明の有無)で読み比べ、1件だけ浮くものを submit せよ。";
    },
    reward: 0,
    rewardLabel: "",
    // Owen は初対面。結論は既に自班で出ている(09 #5)。「同じ結論だ」と返し、
    // 疑いは明言せず「確認したいことは残っている」という一言だけに乗せる(K03 への布石)。
    successChat: {
      channelId: "owen",
      text: "OP-MAGPIE か。うちの班と同じだ。あれは金目当ての別口で、リストに紛れていただけだ。手口じゃなく、そのあとの動きで分けた——それでいい。……確認したいことはいくつか残ってる。また連絡する。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} は筋が通っている方だ。何も盗らず、元に戻して、理由を残している。もう一度、4件の「そのあと」を見比べてくれ。`,
    }),
  },
};

const M11_CAT_AND_MOUSE: Mission = {
  id: "m11-cat-and-mouse",
  title: "通信経路の再構成: 出口の先にあるもの",
  briefing: [
    "corpsec のネットワークインテリジェンス基盤 corpsec-netint (10.0.2.22) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/netint/loki/ の受動観測データを確認せよ(cat / grep が使える)。出口 IP は beacon-endpoints.md、中継経路の再構成は relay-path.md。",
    "出口 IP は観測窓ごとに変わる。4つの観測窓すべてで不変だった中継点を1つ特定し、その台帳名を `submit <台帳名>` で報告せよ(例: submit greyferry)。",
  ],
  mail: {
    fromName: "社内セキュリティチーム",
    from: "root@corpsec.co.uk",
    subject: "「ロキ」の通信、出口をいくら潰しても届かない — 経路を見てほしい",
    preview: "先の系統特定のあと、あの C2 をネットワーク班が数ヶ月受動観測した。出口はローテーションが激しい。経路に一貫したものがあるか外の目で確認してほしい。",
    timestamp: "07/24 09:00",
    displayOrder: 42,
    body: [
      "お疲れ様です。",
      "",
      "先の系統特定を受けて、ネットワーク班があの検体の C2 を",
      "数ヶ月ぶん受動観測してデータをまとめた。",
      "",
      "問題は、出口 IP のローテーションが激しくて、こちらが1つ止めても",
      "数日で別の出口に移ってしまうことだ。出口を追っても本体に届かない。",
      "",
      "確認してほしいのは1点。観測窓をまたいで、この通信経路に",
      "一貫して変わらない部分があるかどうか。あるなら、その識別名を",
      "submit で報告してくれ。",
      "",
      "アクセスは corpsec-netint (10.0.2.22)。",
      "ssh analyst@10.0.2.22 (パスワード: Corpsec-NetInt-2026)。",
      "読み取りだけにしてくれ。",
      "",
      "- 社内セキュリティチーム",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "c02-owen-shaw",
  submit: {
    // デコイは本ホスト(corpsec-netint)にしか出てこない新規 IP に限る。既出の 45.77.12.30
    // (M08 で遮断した C2)/ 185.220.101.47(dropzone /var/backups の前月ログイン)は relay データ内
    // では回収するが、他ミッションの解答プールと衝突させないため decoys には入れない
    // (incorrectMessage 側だけで「出口だ」と拾う)。
    answer: "greyferry",
    decoys: ["91.219.28.14", "103.26.128.55", "146.70.99.18"],
    successMessage:
      "報告を受理。出口の総入れ替えを跨いで不変の中継点を greyferry と特定。",
    successBanner: [
      "finding : 出口 IP は観測窓ごとに総入れ替え。最後から2番目のホップのみ4窓すべてで不変(同一の自己署名証明書)",
      "note    : corpsec 台帳名 greyferry。2023 年以降の複数回の経路再構成を跨いで継続使用",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim();
      const exitIps = [
        "91.219.28.14",
        "103.26.128.55",
        "146.70.99.18",
        "45.77.12.30",
        "185.220.101.47",
      ];
      if (exitIps.includes(p) || /^\d{1,3}(\.\d{1,3}){3}$/.test(p)) {
        return `不正解: ${flag} は観測窓ごとに入れ替わる出口だ。4つの窓すべてで不変なのは中継側の要素。relay-path.md の結論を読め。`;
      }
      return "不正解: /srv/netint/loki/relay-path.md を読み、4つの観測窓すべてで不変だった中継点の台帳名を submit せよ。";
    },
    reward: 400,
    rewardLabel: "経路照合報酬(「ロキ」の通信インフラ)",
    successChat: {
      channelId: "security-team",
      text: "greyferry か。出口をいくら潰しても本体に届かなかった理由がこれだ。ネットワーク班にこの中継点を渡して重点監視に回す。経路が変わってもここを突き合わせれば追える。次も頼む。",
    },
    incorrectChat: (flag) => ({
      channelId: "security-team",
      text: `${flag} は出口側だ。窓ごとに使い捨てられている。relay-path.md の中継経路の再構成をもう一度確認してくれ。`,
    }),
  },
};

const K03_OLD_HABITS: Mission = {
  id: "k03-old-habits",
  title: "時系列相関: 崩れないパターン",
  briefing: [
    "ロンドン警視庁の Owen Shaw から時系列相関の依頼。met-timeline (10.0.3.11) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/timeline/loki/ の sessions.csv(事案別のセッション開始時刻)と relay-firstseen.md(中継チェーンの初出時刻)を読め(cat / grep が使える)。",
    "壁時計ではバラバラに見えるセッション時刻を、中継チェーンの初出時刻からの経過へ正規化せよ。中継の組み替えを跨いで崩れないパターンが1つある。",
    "alignment.md に当方の作業メモがある。崩れなかったパターンの追跡符牒を `submit <符牒>` で報告せよ(例: submit nightjar)。",
  ],
  mail: {
    fromName: "Owen Shaw",
    from: "o.shaw@met-cyber.example",
    subject: "時刻の相関を1件見てほしい — 中継を替えても残るもの",
    preview: "前回の礼はまた。今度は時系列の話だ。中継の組み替えを跨いで崩れない相関が1つあると踏んでいる。うちの見立てが正しいか、外の目で確認してほしい。",
    timestamp: "07/25 09:00",
    displayOrder: 43,
    body: [
      "また連絡した。ロンドン警視庁の Owen Shaw。",
      "",
      "「ロキ」と見て照合している事案から、セッションの開始時刻を",
      "4件ぶん抜き出した。壁時計で並べるとバラバラだ——出口の国が",
      "毎回違うからな。",
      "",
      "俺の見立てはこうだ。中継チェーンを立てた時刻を起点に測り直すと、",
      "この時刻はどの事案でも同じスケジュールに乗る。中継を組み替えても、",
      "その測り方だけは変わっていない。",
      "",
      "正しいかどうか、外の目で確認してほしい。中継の初出時刻は",
      "relay-firstseen.md に入れてある。崩れなかったパターンの符牒を",
      "submit で教えてくれ。",
      "",
      "アクセスは met-timeline (10.0.3.11)。",
      "ssh guest@10.0.3.11 (パスワード: Met-Timeline-2026)。読み取り専用だ。",
      "",
      "- O. Shaw",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m11-cat-and-mouse",
  submit: {
    answer: "nightjar",
    decoys: ["kingfisher", "redwing"],
    successMessage:
      "報告を受理。中継の組み替えを跨いで崩れないパターンは nightjar のみ(位相が provisioning に固定)。",
    successBanner: [
      "finding : セッション開始時刻を中継チェーン初出からの経過へ正規化すると、4事案すべてで +71h → 以降 24h 間隔 40 分幅に一致",
      "note    : 位相は暦ではなく provisioning に固定。2023 年以降の複数回の中継組み替えを跨いで不変(Met 符牒 nightjar)",
      "basis   : kingfisher / redwing は relay 切り替えを跨ぐと崩れ棄却。壁時計の時刻は出口の地理で揺れる",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase();
      if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(p)) {
        return `不正解: ${flag} は壁時計の時刻そのものだ。出口の地理で揺れる。中継チェーンが初出した時刻からの経過で正規化し直せ。`;
      }
      if (p === "kingfisher" || p === "redwing") {
        return `不正解: ${flag} は alignment.md で棄却された仮説だ(中継の組み替えを跨ぐと崩れる)。4事案すべてで崩れなかったパターンの符牒を submit せよ。`;
      }
      return "不正解: /srv/timeline/loki/alignment.md の作業メモを読み、正規化後に4事案すべてで一致したパターンの追跡符牒を submit せよ。";
    },
    reward: 0,
    rewardLabel: "",
    // Owen は協力者を買収しない(4.9)。分析の正しさは認めるが、疑いは証拠と分ける(4.6 / 4.12)。
    // K03 の payload = 「そのやり方を、どこで覚えた?」を一度だけ。断定・立件はしない。
    successChat: {
      channelId: "owen",
      text: "nightjar で合ってる。中継初出を起点に測り直す——うちの班がそこに辿り着くのに三年かかった。君は最初からそこを見ていた。……一つだけ訊いていいか。そのやり方を、どこで覚えた? 答えたくないなら、それでいい。ただ、覚えておく。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} じゃない。壁時計や事案間の間隔は、中継を替えると崩れる。崩れなかったのは1つだけだ。alignment.md をもう一度。`,
    }),
  },
};

export const CHAPTER4_MISSIONS: Mission[] = [
  M10_MALWARE_TRACE,
  C02_OWEN_SHAW,
  M11_CAT_AND_MOUSE,
  K03_OLD_HABITS,
];
