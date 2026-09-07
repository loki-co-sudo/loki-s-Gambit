import type { Mission } from "./missionManager";

/**
 * Chapter 6 INDEPENDENT。
 *
 * K04 の後、`assistanceMode` は independent (コマンドビルダー固定)。Loki の存在感を一度
 * 薄め、普通の仕事を淡々とこなす期間 (`docs/15` §5 Ch6)。監修方針:
 * - 時間跳躍・ショック・missing hours には一切触れない。完全な日常業務トーン。
 *   Maya は K04 のことも corpsec のことも知らない。
 * - 依頼者は Maya に戻す (institutional な安全側。Ch1 の低リスク調査に近い)。
 * - MAIL は依頼と接続情報、攻略観点は briefing、CHAT は短い業務反応に分離する。
 * - Successor / Hidden の観測点は置かない (Ch6 は時間跳躍の再解釈に関与しない。
 *   Hidden の4マーカーは world.ts + K04 で配置済み。`docs/15` §5 / §8)。
 *
 * M15 PRIVILEGE II:
 * - M06 PRIVILEGE (sudo の過剰な NOPASSWD) の "II"。今度は **SUID** = 別の権限昇格
 *   プリミティブ。argus-hardening (10.0.2.48) の SUID/SGID 棚卸し
 *   (`/opt/ops/suid-inventory.md`) を読み、権限昇格に悪用できる1本 =
 *   `/usr/local/bin/logwrap` (SUID root + ユーザー由来の引数 + 書き込み可能ディレクトリの
 *   ワイルドカード tar) を submit。
 * - デコイ: `/usr/bin/passwd` (OS 標準、シェルに化けない) / `/usr/local/bin/dbdump`
 *   (SGID dba = root ではない、引数固定、実行後に権限を落とす)。
 *   「SUID root 全部が問題ではなく、シェル取得/任意書き込み/引数素通しがあるものだけ」。
 * - このゲームに `find` / `ls -l` が無いため、棚卸しドキュメントを「find の結果 + 由来」
 *   として読ませる (M10/M11/M13 の cat-doc-submit パターン)。
 *
 * M14 WEB INCIDENT:
 * - Maya の顧客サイトに設置された webshell を特定する調査。K01 / M01 と同じ
 *   「悪性と無関係の弁別」型。argus-webhost (10.0.2.47) に SSH で入り、
 *   /var/log/nginx/access.log と /var/www/html/uploads/ を読む。
 * - 目的 (submit): uploads/ の不正な PHP ファイル名 = `thumb.php` (難読化 Web シェル。
 *   外部 IP 203.0.113.42 が投稿口 avatar-upload.php 経由で設置し、以後 30 時間ほど
 *   単一 IP・スクリプト UA で POST を反復)。
 * - デコイ: `profile_9f3c.png` (正規の利用者が1度アップロード → 数回 GET のみ) /
 *   `avatar-upload.php` (悪用された「入口」であって「設置物」ではない。締め直しは Maya)。
 * - independent モードの submit ビルダーは discoveredAnswers にある値しか候補に出せない。
 *   3トークンはすべて access.log 本文と `ls uploads/` / `ls account/` に literal で現れる。
 *
 * C03 AFTERMATH:
 * - C02 OWEN SHAW の反転。C02 は「筋の通った3件に金銭目的の1件が混じる」= 悪目立ちする
 *   1件を選ぶ。C03 は「4件とも動機が読める侵入だが、1件だけ全域の権限を得たのに
 *   持ち出しも破壊も実効的な再訪もなく、目的が読めない」= その1件を選ぶ。
 * - 新規ホスト met-aftermath (10.0.3.12) の /srv/aftermath/OP-*.md 4件を「侵入後の行動」
 *   (持ち出し / 永続化 / 改変)で読み比べ、`submit OP-DUNLIN`。
 *   デコイ = OP-GODWIT(闇市場向け一括持ち出し=金銭)/ OP-CURLEW(休眠型永続化=長期
 *   アクセス確保)/ OP-REDSHANK(ログ破壊+改ざん=妨害と誇示)。
 * - 依頼者 Owen。報酬なし(`reward: 0`、Owen は買収されない。C02 と同じ)。
 *   successChat で「4件のうち1件は主人公が対応した件」と明かし、他と同じ目で読んだかを
 *   見ていた、と告げる(`docs/14` 4.6 = 正当な仕事も証拠として評価)。C04(Ch7 の
 *   限定協力)への布石は「頼む」ではなく「一緒に見る」。
 * - 事後要約は行為ベースのみ。actor 名 / プロファイル名 / 「ロキ」は書かない。
 * - Successor 必須 Trace / Hidden の観測点は置かない。時間跳躍・ショック・P960 に触れない。
 *
 * M16 FORENSICS:
 * - M14 の続き。侵入者は webshell 経由で webadmin のログイン鍵を増やし、そのまま
 *   SSH ログインした。その時間帯 (27/Jul 03:00-04:00) の auth.log セグメントだけが
 *   集約前に差し替えられている。argus-logstore (10.0.2.49) の
 *   /srv/logs/argus-webhost/ で integrity-manifest.md と forensics-notes.md、
 *   wtmp.txt を読み、検証 FAIL + ハッシュ鎖が非連結のセグメント =
 *   `auth.log-2026072703` を submit (`<ログ名>-<YYYYMMDDHH>`)。
 * - デコイ: `access.log-2026072703` (同時間帯の access.log。webshell の POST を記録した
 *   側で行数・sha256 一致、鎖も linked) / `auth.log-2026072621` (前日夜の無関係な
 *   総当たりを記録しただけ。Failed password が並ぶが行数・sha256 一致)。
 *   検証 FAIL + 鎖断絶 vs 検証 OK で弁別する (M15 の dbdump と同型)。
 * - 決め手は wtmp.txt: 消された SSH セッションがバイナリ側には残っている
 *   (flat file だけ改ざん)。攻撃手順の語は banner のみ。
 * - 3トークンはすべて integrity-manifest.md と forensics-notes.md に literal で現れる。
 */

const M14_WEB_INCIDENT: Mission = {
  id: "m14-web-incident",
  title: "Web インシデント調査: 顧客サイトの不正ファイル",
  briefing: [
    "Maya の顧客サイトの Web サーバーに SSH 接続せよ。argus-webhost (10.0.2.47)、認証情報は依頼メール本文。",
    "/var/log/nginx/access.log のアクセス記録と /var/www/html/uploads/ 配下のファイルを確認せよ(cd / ls / cat / grep が使える)。",
    "uploads/ に置かれた不正な PHP ファイルを1つ特定し、そのファイル名を `submit <ファイル名>` で報告せよ(例: submit thumb.php)。",
    "正規の利用者が最近アップロードした画像もある。アクセスパターン(誰が・何回・どの時間帯に・どの手段で叩いているか)で見分けること。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "顧客サイトに見覚えのないファイル",
    preview: "ホスティング業者から、アップロード先に知らない PHP があると連絡が来ました。中を見てもらえますか。",
    timestamp: "07/30 09:00",
    displayOrder: 60,
    body: [
      "お疲れ様です。",
      "",
      "顧客のひとつ(小さな公開サイト)で、ホスティング業者から",
      "「アップロード先に見覚えのない PHP ファイルがある」と連絡がありました。",
      "サイト自体は普通に動いています。",
      "",
      "調査用アカウントを用意しました。SSH で入って、アクセスログと",
      "uploads/ の中身を確認してください。どれが攻撃者の置いたファイルか、",
      "1つ特定して名前を送ってもらえれば、こちらで削除と投稿口の締め直しをします。",
      "",
      "argus-webhost (10.0.2.47)",
      "ssh webadmin@10.0.2.47",
      "パスワード: Argus-WebHost-2026",
      "",
      "読み取りだけでお願いします。最近アバターを変えた利用者もいるはずなので、",
      "正規のアップロードと混同しないように。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "k04-the-gambit",
  submit: {
    answer: "thumb.php",
    decoys: ["avatar-upload.php", "profile_9f3c.png"],
    successMessage:
      "報告を受理。uploads/thumb.php を攻撃者が設置した Web シェルと特定。外部 IP 203.0.113.42 が投稿口経由で設置し、以後およそ 30 時間 POST を反復している。",
    successBanner: [
      "finding : /var/www/html/uploads/thumb.php — 難読化 PHP(eval($_POST[...]))。203.0.113.42 が avatar-upload.php 経由で設置後、単一 IP・スクリプト UA で反復 POST",
      "note    : profile_9f3c.png は認証済み利用者が1度アップロード → 数回 GET のみ。avatar-upload.php は悪用された投稿口(認証・拡張子チェックなし)で設置物ではない",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase().replace(/^\/+/, "").replace(/^uploads\//, "").replace(/^account\//, "");
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(p)) {
        return `${flag} は接続元 IP だ。報告するのは uploads/ に設置された不正なファイル名。`;
      }
      if (/\.(png|jpe?g|gif|webp)$/.test(p)) {
        return `${flag} は正規の利用者が1度アップロードし、数回 GET されただけの画像だ。同じ IP から何時間も POST が続いているファイルを access.log で確認する。`;
      }
      if (p === "avatar-upload.php") {
        return "avatar-upload.php は悪用された投稿口(認証も拡張子チェックもない)で、締め直しは Maya が行う。報告するのは、そこから設置された不正ファイルの名前。";
      }
      return "報告値を確認できない。/var/www/html/uploads/ の各ファイルを cat し、/var/log/nginx/access.log のアクセスパターンと突き合わせて、不正な .php ファイル名を submit する。";
    },
    reward: 350,
    rewardLabel: "Web インシデント調査報酬(顧客サイトの不正ファイル特定)",
    successChat: {
      channelId: "maya",
      text: "thumb.php ですね。削除して、avatar-upload.php は一旦止めて認証と拡張子チェックを入れます。1度きりのアップロードと、何時間も叩かれ続けているファイル——ログの形が違うだけで分けられる。助かりました。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag}、ログのパターンは他と同じですか。設置されたファイルなら、置かれたあとに同じ IP から繰り返しアクセスされているはずです。uploads/ をもう一度見てください。`,
    }),
  },
};

const M15_PRIVILEGE_II: Mission = {
  id: "m15-privilege-ii",
  title: "権限昇格レビュー: SUID の攻撃面",
  briefing: [
    "Maya の顧客が監査に向けて用意したハードニング済みビルドをレビューする。argus-hardening (10.0.2.48) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/opt/ops/suid-inventory.md に SUID/SGID の棚卸し(各エントリの由来・引数の扱いつき)がある。cat / grep で読める。",
    "OS 標準の SUID は通常機能に必要でシェルには化けない。root 特権 + ユーザー由来の引数 + 書き込み可能ディレクトリのワイルドカード、が揃った1本だけが権限昇格に使える。",
    "そのバイナリのパスを `submit <パス>` で報告せよ(例: submit /usr/local/bin/logwrap)。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "監査前レビュー: SUID の棚卸し",
    preview: "顧客がハードニング済みビルドを立てました。外部監査の前に SUID まわりを一度見てもらえますか。",
    timestamp: "07/31 09:00",
    displayOrder: 61,
    body: [
      "お疲れ様です。",
      "",
      "顧客のひとつが、外部監査に向けてサーバーをハードニング済みビルドで",
      "立て直しました。sudo の設定も含めて一通り見直したそうです。",
      "",
      "見てほしいのは SUID / SGID の攻撃面です。棚卸し(各バイナリの由来と",
      "引数の扱いつき)を /opt/ops/suid-inventory.md に置いてあります。",
      "この中で、権限昇格に悪用できるものが1つあれば、そのパスを送ってください。",
      "監査で指摘される前にこちらで対応します。",
      "",
      "argus-hardening (10.0.2.48)",
      "ssh webadmin@10.0.2.48",
      "パスワード: Argus-Hardening-2026",
      "",
      "読み取りだけでお願いします。標準の SUID まで拾わないように——",
      "問題になるのは、あとから足された便利ツールの類です。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m14-web-incident",
  submit: {
    answer: "/usr/local/bin/logwrap",
    decoys: ["/usr/bin/passwd", "/usr/local/bin/dbdump"],
    successMessage:
      "報告を受理。/usr/local/bin/logwrap を権限昇格に悪用可能な SUID と特定。SUID root のまま /var/log/app/ 配下をワイルドカードで tar にまとめており、同ディレクトリに書き込める利用者が tar のオプション注入で root 実行できる。",
    successBanner: [
      "finding : /usr/local/bin/logwrap — SUID root + 出力先をユーザー引数で受け取り + /var/log/app/(app グループ書込可)を tar `*` 展開。--checkpoint-action 系のオプション注入で root コマンド実行",
      "note    : passwd / su / sudo / chsh は OS 標準でシェル化不可。dbdump は SGID dba(非 root)+ 引数固定で悪用経路なし",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase().replace(/\/+$/, "");
      if (["/usr/bin/passwd", "/usr/bin/su", "/usr/bin/sudo", "/usr/bin/chsh", "passwd", "su", "sudo", "chsh"].includes(p)) {
        return `${flag} は OS 標準の SUID だ。inventory の由来どおり通常機能に必要で、シェル取得や任意書き込みには使えない。`;
      }
      if (p === "/usr/local/bin/dbdump" || p === "dbdump") {
        return "dbdump は SGID(root ではなく dba グループ)で、DB 名も設定ファイルから読み、実行後に権限を落とす。ここから昇格する経路は無い。";
      }
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(p)) {
        return `${flag} は IP だ。報告するのは SUID バイナリのパス。`;
      }
      return "報告値を確認できない。/opt/ops/suid-inventory.md の各エントリの由来と引数の扱いを読み、root 特権 + ユーザー引数 + 書き込み可能ディレクトリのワイルドカードが揃ったパスを submit する。";
    },
    reward: 400,
    rewardLabel: "権限昇格レビュー報酬(SUID の攻撃面)",
    successChat: {
      channelId: "maya",
      text: "logwrap ですね。SUID を落として、必要なら引数固定の sudo ラッパーに置き換えるよう客先に出します。標準の SUID と、あとから足された便利ツールを分けて見られれば十分です。助かりました。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag} は inventory の由来を見るとどうですか。標準の SUID か、権限を落としているものなら、そこから root にはなれないはずです。あとから足された1本を探してください。`,
    }),
  },
};

const M16_FORENSICS: Mission = {
  id: "m16-forensics",
  title: "フォレンジック: 認証ログの真正性確認",
  briefing: [
    "先日 webshell を特定した顧客サイトの続き。侵入者の行動時系列を作るため、集約サーバ argus-logstore (10.0.2.49) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/logs/argus-webhost/ に、その顧客サイトから集約した認証ログ(auth.log)、last 出力(wtmp.txt)、完全性台帳(integrity-manifest.md)、解析メモ(forensics-notes.md)がある。cat / grep で読める。",
    "integrity-manifest.md は 1 時間ごとのログセグメントに記録行数・sha256・検証結果・ハッシュ鎖の連結状態を持つ。検証 FAIL かつ そこから以降のチェーンが再連結していないセグメントが、集約前に差し替えられたものだ。",
    "そのセグメントの識別子を `submit <ログ名>-<YYYYMMDDHH>` で報告せよ。行数が多くても記録と一致しハッシュ鎖が切れていないもの(無関係な総当たりを記録しただけのセグメント等)は対象外。",
  ],
  mail: {
    fromName: "Maya Whitmore",
    from: "maya.whitmore@argus-sec.example",
    subject: "認証ログの真正性確認: 集約サーバとの突き合わせ",
    preview: "先日の顧客サイトの続きです。侵入者の行動を時系列にしていたら、認証ログだけ辻褄が合いません。",
    timestamp: "08/01 09:00",
    displayOrder: 62,
    body: [
      "お疲れ様です。",
      "",
      "先日 webshell を見つけた顧客サイトの続きです。侵入者が何をしたのか",
      "時系列にまとめていたのですが、認証ログ(auth.log)の一部だけ抜けています。",
      "アクセスログでは動きがある時間帯なのに、対応する SSH ログインが出てきません。",
      "",
      "その顧客のログはこちらの集約サーバに長期保管してあります。調査用アカウントを",
      "用意したので、完全性台帳と解析メモを見て、どのログセグメントが",
      "集約前に差し替えられたか 1 つ特定してください。台帳には 1 時間ごとの",
      "記録行数とハッシュ鎖の状態が残っています。",
      "",
      "argus-logstore (10.0.2.49)",
      "ssh webadmin@10.0.2.49",
      "パスワード: Argus-LogStore-2026",
      "",
      "読み取りだけでお願いします。行数が合わないだけで鎖が切れていないものは、",
      "総当たりやログローテートの境界で説明がつくことが多いので注意してください。",
      "",
      "- Maya",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m15-privilege-ii",
  submit: {
    answer: "auth.log-2026072703",
    decoys: ["access.log-2026072703", "auth.log-2026072621"],
    successMessage:
      "報告を受理。27/Jul 03:00-04:00 の auth.log セグメントが集約前に差し替えられていたと確認。webshell で追加した鍵を使った SSH セッションの記録が、フラットファイルからだけ消されている。",
    successBanner: [
      "finding : auth.log-2026072703 — integrity-manifest で記録 47 行に対し実体 0 行(まるごと削除)、検証 FAIL。当該セグメント以降ハッシュ鎖が非連結。webshell 経由で webadmin の authorized_keys に鍵を追加した後の SSH セッション(Accepted publickey / session opened, 203.0.113.42)が抹消されている",
      "note    : wtmp.txt(last 出力)には同セッション(webadmin pts/1 203.0.113.42 03:25-04:58)が残存 — フラットファイルのみ改ざん。access.log-2026072703 は行数・sha256 とも一致。auth.log-2026072621 の Failed password 連発は無関係の総当たり(45.9.148.30)で改変なし",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase().replace(/\s+/g, "");
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(p)) {
        return `${flag} は接続元 IP だ。報告するのは、差し替えられたログセグメントの識別子(ログ名-時刻)。`;
      }
      if (/^access\.log-\d{10}$/.test(p)) {
        return "access.log の同時間帯セグメントは記録行数も sha256 も台帳と一致し、ハッシュ鎖も linked のままだ。webshell への POST を記録した側であって、消された側ではない。";
      }
      if (p === "auth.log-2026072621") {
        return "そのセグメントは invalid user への Failed password が連続するが、記録行数(63)も sha256 も台帳と一致する。無関係な総当たりを記録しただけで、触られていない。";
      }
      if (p === "auth.log" || p === "access.log") {
        return "ファイル単位ではなく、どの時間セグメントが差し替えられたかを報告する。integrity-manifest.md で検証 FAIL のセグメントを時刻つきで submit する。";
      }
      return "報告値を確認できない。integrity-manifest.md で検証が FAIL かつ そこから以降のハッシュ鎖が再連結していないセグメントを submit する(形式: submit auth.log-YYYYMMDDHH)。";
    },
    reward: 450,
    rewardLabel: "フォレンジック報酬(認証ログの真正性確認)",
    successChat: {
      channelId: "maya",
      text: "セグメント差し替えですね。27 日 03 時台の auth.log は信用しない前提で、侵入者の行動は wtmp と webshell のアクセスパターンから再構成します。増やされたログイン鍵も洗って客先に出します。1 時間分だけ消して、バイナリ側を消し忘れる——助かりました。",
    },
    incorrectChat: (flag) => ({
      channelId: "maya",
      text: `${flag}、台帳の検証結果はどうなっていますか。対象は検証 FAIL が出ていて、その先でハッシュ鎖が切れたままのセグメントです。`,
    }),
  },
};

const C03_AFTERMATH: Mission = {
  id: "c03-aftermath",
  title: "事後要約の照合: 動機の読めない1件",
  briefing: [
    "ロンドン警視庁の Owen Shaw から事後要約の照合依頼。met-aftermath (10.0.3.12) に SSH 接続せよ(認証情報は依頼メール本文)。",
    "/srv/aftermath/ の OP-*.md 4件を読め(cd / ls / cat / grep が使える)。",
    "侵入経路ではなく「侵入後の行動」を見比べよ。持ち出し・永続化・改変のどれかで動機が読める件が3つある。",
    "残る1件は、全域の権限を得たのに持ち出しも破壊も実効的な再訪もなく、目的が読めない。その事案コードを `submit <コード>` で報告せよ(コードは OP-HERON の形式。大文字のまま)。",
  ],
  mail: {
    fromName: "Owen Shaw",
    from: "o.shaw@met-cyber.example",
    subject: "事後要約をもう1件",
    preview: "前に聞いたことは、まだ気にしています。それとは別に、4件見てほしい。",
    timestamp: "08/02 09:00",
    displayOrder: 63,
    body: [
      "Owenです。",
      "",
      "前に聞いたことは、まだ気にしています。それとは別に、見てほしいものがある。",
      "",
      "匿名化した事後要約を4件置きました。侵入経路ではなく、",
      "入ったあとに何をしたかで見比べてください。",
      "",
      "前回は、筋の通った3件に1件だけ筋の悪いのが混じっていました。",
      "今回は逆です。筋の悪いのは混じっていません。1件だけ、筋そのものが無い。",
      "",
      "met-aftermath (10.0.3.12)",
      "ssh guest@10.0.3.12",
      "パスワード: Met-Aftermath-2026",
      "",
      "読み取り専用です。",
      "",
      "- O. Shaw",
    ],
  },
  accepted: false,
  completed: false,
  read: false,
  requiresMissionId: "m16-forensics",
  submit: {
    answer: "OP-DUNLIN",
    decoys: ["OP-GODWIT", "OP-CURLEW", "OP-REDSHANK"],
    successMessage:
      "報告を受理。OP-DUNLIN のみ、管理者相当の権限を得た後に持ち出し・実効的な永続化・改変のいずれも無い(到達可能だった機微データへのアクセス記録もなく、列挙のみ)。",
    successBanner: [
      "outlier : OP-DUNLIN — 権限取得後、持ち出し 0 / 改変なし / 機微データ領域へのアクセス記録なし(列挙系コマンドのみ)。cron 1件は対応側が同セッションで除去、C2 再接続なし",
      "basis   : 侵入後の行動。他3件は 闇市場向けの一括持ち出し / 検知回避の休眠型永続化 / ログ破壊と改ざん のいずれかで動機が読める",
      "status  : accepted",
    ],
    incorrectMessage: (flag) => {
      const p = flag.trim().toUpperCase().replace(/^OP[-\s]?/, "OP-");
      if (p === "OP-DUNLIN") {
        return "事案コードは大文字のまま提出する(submit OP-DUNLIN)。";
      }
      if (p === "OP-GODWIT") {
        return `${flag} は顧客データを一括で持ち出し、闇市場に流している。動機は金銭で、読める。目的が読めない1件を探す。`;
      }
      if (p === "OP-CURLEW") {
        return `${flag} は検知を避ける休眠型の永続化を残している。長期アクセスの確保が目的で、読める。目的が読めない1件を探す。`;
      }
      if (p === "OP-REDSHANK") {
        return `${flag} はログを破壊し、ポータルを改ざんしている。妨害と誇示が目的で、読める。目的が読めない1件を探す。`;
      }
      return "報告値を確認できない。/srv/aftermath/ の OP-*.md 4件を「侵入後の行動」で読み比べ、全域の権限を得たのに持ち出しも破壊も再訪もない1件を submit する。";
    },
    reward: 0,
    rewardLabel: "",
    successChat: {
      channelId: "owen",
      text: "OP-DUNLIN。こっちも同じところで止まっていました。入って、全部見て、何も持たずに出ていく——盗みでも、嫌がらせでもない。あの4件のうち1件は、あなたが対応した件です。匿名化はしてある。承知の上で混ぜた。他と同じ目で読むか、それが知りたかった。読んでくれましたね。動機が読めないものは、追い方も変わる。次は、頼むんじゃなくて、一緒に見ることになるかもしれない。",
    },
    incorrectChat: (flag) => ({
      channelId: "owen",
      text: `${flag} は動機が見えます。私が引っかかっているのは、動機が見えない方です。侵入後の行動だけ、もう一度。`,
    }),
  },
};

export const CHAPTER6_MISSIONS: Mission[] = [
  M14_WEB_INCIDENT,
  M15_PRIVILEGE_II,
  M16_FORENSICS,
  C03_AFTERMATH,
];
