import type { Mission } from "./missionManager";

/**
 * Chapter 6 INDEPENDENT。
 * K04 後は Loki の存在感を薄め、普通の仕事を淡々とこなす。
 * MAIL は依頼、攻略観点は briefing、CHAT は短い業務反応に分離する。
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
    fromName: "Maya Whitmore", from: "maya.whitmore@argus-sec.example", subject: "顧客サイトに見覚えのないファイル",
    preview: "ホスティング業者から、アップロード先に知らない PHP があると連絡が来ました。中を見てもらえますか。", timestamp: "07/30 09:00", displayOrder: 60,
    body: ["お疲れ様です。", "", "顧客のひとつ(小さな公開サイト)で、ホスティング業者から", "「アップロード先に見覚えのない PHP ファイルがある」と連絡がありました。", "サイト自体は普通に動いています。", "", "調査用アカウントを用意しました。SSH で入って、アクセスログと", "uploads/ の中身を確認してください。どれが攻撃者の置いたファイルか、", "1つ特定して名前を送ってもらえれば、こちらで削除と投稿口の締め直しをします。", "", "argus-webhost (10.0.2.47)", "ssh webadmin@10.0.2.47", "パスワード: Argus-WebHost-2026", "", "読み取りだけでお願いします。最近アバターを変えた利用者もいるはずなので、", "正規のアップロードと混同しないように。", "", "- Maya"],
  },
  accepted: false, completed: false, read: false, requiresMissionId: "k04-the-gambit",
  submit: {
    answer: "thumb.php", decoys: ["avatar-upload.php", "profile_9f3c.png"],
    successMessage: "報告を受理。uploads/thumb.php を攻撃者が設置した Web シェルと特定。外部 IP 203.0.113.42 が投稿口経由で設置し、以後およそ 30 時間 POST を反復している。",
    successBanner: ["finding : /var/www/html/uploads/thumb.php — 難読化 PHP(eval($_POST[...]))。203.0.113.42 が avatar-upload.php 経由で設置後、単一 IP・スクリプト UA で反復 POST", "note    : profile_9f3c.png は認証済み利用者が1度アップロード → 数回 GET のみ。avatar-upload.php は悪用された投稿口(認証・拡張子チェックなし)で設置物ではない", "status  : accepted"],
    incorrectMessage: (flag) => {
      const p = flag.trim().toLowerCase().replace(/^\/+/, "").replace(/^uploads\//, "").replace(/^account\//, "");
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(p)) return `${flag} は接続元 IP だ。報告するのは uploads/ に設置された不正なファイル名。`;
      if (/\.(png|jpe?g|gif|webp)$/.test(p)) return `${flag} は正規の利用者が1度アップロードし、数回 GET されただけの画像だ。同じ IP から何時間も POST が続いているファイルを access.log で確認する。`;
      if (p === "avatar-upload.php") return "avatar-upload.php は悪用された投稿口(認証も拡張子チェックもない)で、締め直しは Maya が行う。報告するのは、そこから設置された不正ファイルの名前。";
      return "報告値を確認できない。/var/www/html/uploads/ の各ファイルを cat し、/var/log/nginx/access.log のアクセスパターンと突き合わせて、不正な .php ファイル名を submit する。";
    },
    reward: 350, rewardLabel: "Web インシデント調査報酬(顧客サイトの不正ファイル特定)",
    successChat: { channelId: "maya", text: "thumb.php ですね。削除して、投稿口もこちらで止めます。助かりました。" },
    incorrectChat: (flag) => ({ channelId: "maya", text: `${flag}、ログのパターンは他と同じですか。uploads/ をもう一度見てください。` }),
  },
};

const M15_PRIVILEGE_II: Mission = {
  id: "m15-privilege-ii", title: "権限昇格レビュー: SUID の攻撃面",
  briefing: ["Maya の顧客が監査に向けて用意したハードニング済みビルドをレビューする。argus-hardening (10.0.2.48) に SSH 接続せよ(認証情報は依頼メール本文)。", "/opt/ops/suid-inventory.md に SUID/SGID の棚卸し(各エントリの由来・引数の扱いつき)がある。cat / grep で読める。", "OS 標準の SUID は通常機能に必要でシェルには化けない。root 特権 + ユーザー由来の引数 + 書き込み可能ディレクトリのワイルドカード、が揃った1本だけが権限昇格に使える。", "そのバイナリのパスを `submit <パス>` で報告せよ(例: submit /usr/local/bin/logwrap)。"],
  mail: { fromName: "Maya Whitmore", from: "maya.whitmore@argus-sec.example", subject: "監査前レビュー: SUID の棚卸し", preview: "顧客がハードニング済みビルドを立てました。外部監査の前に SUID まわりを一度見てもらえますか。", timestamp: "07/31 09:00", displayOrder: 61,
    body: ["お疲れ様です。", "", "顧客のひとつが、外部監査に向けてサーバーをハードニング済みビルドで", "立て直しました。sudo の設定も含めて一通り見直したそうです。", "", "見てほしいのは SUID / SGID の攻撃面です。棚卸し(各バイナリの由来と", "引数の扱いつき)を /opt/ops/suid-inventory.md に置いてあります。", "この中で、権限昇格に悪用できるものが1つあれば、そのパスを送ってください。", "監査で指摘される前にこちらで対応します。", "", "argus-hardening (10.0.2.48)", "ssh webadmin@10.0.2.48", "パスワード: Argus-Hardening-2026", "", "読み取りだけでお願いします。標準の SUID まで拾わないように——", "問題になるのは、あとから足された便利ツールの類です。", "", "- Maya"] },
  accepted: false, completed: false, read: false, requiresMissionId: "m14-web-incident",
  submit: { answer: "/usr/local/bin/logwrap", decoys: ["/usr/bin/passwd", "/usr/local/bin/dbdump"],
    successMessage: "報告を受理。/usr/local/bin/logwrap を権限昇格に悪用可能な SUID と特定。SUID root のまま /var/log/app/ 配下をワイルドカードで tar にまとめており、同ディレクトリに書き込める利用者が tar のオプション注入で root 実行できる。",
    successBanner: ["finding : /usr/local/bin/logwrap — SUID root + 出力先をユーザー引数で受け取り + /var/log/app/(app グループ書込可)を tar `*` 展開。--checkpoint-action 系のオプション注入で root コマンド実行", "note    : passwd / su / sudo / chsh は OS 標準でシェル化不可。dbdump は SGID dba(非 root)+ 引数固定で悪用経路なし", "status  : accepted"],
    incorrectMessage: (flag) => { const p = flag.trim().toLowerCase().replace(/\/+$/, ""); if (["/usr/bin/passwd", "/usr/bin/su", "/usr/bin/sudo", "/usr/bin/chsh", "passwd", "su", "sudo", "chsh"].includes(p)) return `${flag} は OS 標準の SUID だ。inventory の由来どおり通常機能に必要で、シェル取得や任意書き込みには使えない。`; if (p === "/usr/local/bin/dbdump" || p === "dbdump") return "dbdump は SGID(root ではなく dba グループ)で、DB 名も設定ファイルから読み、実行後に権限を落とす。ここから昇格する経路は無い。"; if (/^\d{1,3}(\.\d{1,3}){3}$/.test(p)) return `${flag} は IP だ。報告するのは SUID バイナリのパス。`; return "報告値を確認できない。/opt/ops/suid-inventory.md の各エントリの由来と引数の扱いを読み、root 特権 + ユーザー引数 + 書き込み可能ディレクトリのワイルドカードが揃ったパスを submit する。"; },
    reward: 400, rewardLabel: "権限昇格レビュー報酬(SUID の攻撃面)", successChat: { channelId: "maya", text: "logwrap ですね。こちらで修正案を出します。助かりました。" },
    incorrectChat: (flag) => ({ channelId: "maya", text: `${flag} は inventory の由来を見るとどうですか。もう一度確認してください。` }),
  },
};

const M16_FORENSICS: Mission = {
  id: "m16-forensics", title: "フォレンジック: 認証ログの真正性確認",
  briefing: ["先日 webshell を特定した顧客サイトの続き。侵入者の行動時系列を作るため、集約サーバ argus-logstore (10.0.2.49) に SSH 接続せよ(認証情報は依頼メール本文)。", "/srv/logs/argus-webhost/ に、その顧客サイトから集約した認証ログ(auth.log)、last 出力(wtmp.txt)、完全性台帳(integrity-manifest.md)、解析メモ(forensics-notes.md)がある。cat / grep で読める。", "integrity-manifest.md は 1 時間ごとのログセグメントに記録行数・sha256・検証結果・ハッシュ鎖の連結状態を持つ。検証 FAIL かつ そこから以降のチェーンが再連結していないセグメントが、集約前に差し替えられたものだ。", "そのセグメントの識別子を `submit <ログ名>-<YYYYMMDDHH>` で報告せよ。行数が多くても記録と一致しハッシュ鎖が切れていないものは対象外。"],
  mail: { fromName: "Maya Whitmore", from: "maya.whitmore@argus-sec.example", subject: "認証ログの真正性確認: 集約サーバとの突き合わせ", preview: "先日の顧客サイトの続きです。侵入者の行動を時系列にしていたら、認証ログだけ辻褄が合いません。", timestamp: "08/01 09:00", displayOrder: 62,
    body: ["お疲れ様です。", "", "先日 webshell を見つけた顧客サイトの続きです。侵入者が何をしたのか", "時系列にまとめていたのですが、認証ログ(auth.log)の一部だけ抜けています。", "アクセスログでは動きがある時間帯なのに、対応する SSH ログインが出てきません。", "", "その顧客のログはこちらの集約サーバに長期保管してあります。調査用アカウントを", "用意したので、完全性台帳と解析メモを見て、どのログセグメントが", "集約前に差し替えられたか 1 つ特定してください。台帳には 1 時間ごとの", "記録行数とハッシュ鎖の状態が残っています。", "", "argus-logstore (10.0.2.49)", "ssh webadmin@10.0.2.49", "パスワード: Argus-LogStore-2026", "", "読み取りだけでお願いします。行数が合わないだけで鎖が切れていないものは、", "総当たりやログローテートの境界で説明がつくことが多いので注意してください。", "", "- Maya"] },
  accepted: false, completed: false, read: false, requiresMissionId: "m15-privilege-ii",
  submit: { answer: "auth.log-2026072703", decoys: ["access.log-2026072703", "auth.log-2026072621"],
    successMessage: "報告を受理。27/Jul 03:00-04:00 の auth.log セグメントが集約前に差し替えられていたと確認。webshell で追加した鍵を使った SSH セッションの記録が、フラットファイルからだけ消されている。",
    successBanner: ["finding : auth.log-2026072703 — integrity-manifest で記録 47 行に対し実体 0 行(まるごと削除)、検証 FAIL。当該セグメント以降ハッシュ鎖が非連結。webshell 経由で webadmin の authorized_keys に鍵を追加した後の SSH セッション(Accepted publickey / session opened, 203.0.113.42)が抹消されている", "note    : wtmp.txt(last 出力)には同セッション(webadmin pts/1 203.0.113.42 03:25-04:58)が残存 — フラットファイルのみ改ざん。access.log-2026072703 は行数・sha256 とも一致。auth.log-2026072621 の Failed password 連発は無関係の総当たり(45.9.148.30)で改変なし", "status  : accepted"],
    incorrectMessage: (flag) => { const p = flag.trim().toLowerCase().replace(/\s+/g, ""); if (/^\d{1,3}(\.\d{1,3}){3}$/.test(p)) return `${flag} は接続元 IP だ。報告するのは、差し替えられたログセグメントの識別子(ログ名-時刻)。`; if (/^access\.log-\d{10}$/.test(p)) return "access.log の同時間帯セグメントは記録行数も sha256 も台帳と一致し、ハッシュ鎖も linked のままだ。webshell への POST を記録した側であって、消された側ではない。"; if (p === "auth.log-2026072621") return "そのセグメントは invalid user への Failed password が連続するが、記録行数(63)も sha256 も台帳と一致する。無関係な総当たりを記録しただけで、触られていない。"; if (p === "auth.log" || p === "access.log") return "ファイル単位ではなく、どの時間セグメントが差し替えられたかを報告する。integrity-manifest.md で検証 FAIL のセグメントを時刻つきで submit する。"; return "報告値を確認できない。integrity-manifest.md で検証が FAIL かつ そこから以降のハッシュ鎖が再連結していないセグメントを submit する(形式: submit auth.log-YYYYMMDDHH)。"; },
    reward: 450, rewardLabel: "フォレンジック報酬(認証ログの真正性確認)", successChat: { channelId: "maya", text: "27 日 03 時台ですね。そこは信用しない前提で組み直します。助かりました。" },
    incorrectChat: (flag) => ({ channelId: "maya", text: `${flag}、台帳の検証結果はどうなっていますか。もう一度確認してください。` }),
  },
};

const C03_AFTERMATH: Mission = {
  id: "c03-aftermath", title: "事後要約の照合: 動機の読めない1件",
  briefing: ["ロンドン警視庁の Owen Shaw から事後要約の照合依頼。met-aftermath (10.0.3.12) に SSH 接続せよ(認証情報は依頼メール本文)。", "/srv/aftermath/ の OP-*.md 4件を読め(cd / ls / cat / grep が使える)。", "侵入経路ではなく「侵入後の行動」を見比べよ。持ち出し・永続化・改変のどれかで動機が読める件が3つある。", "残る1件は、全域の権限を得たのに持ち出しも破壊も実効的な再訪もなく、目的が読めない。その事案コードを `submit <コード>` で報告せよ(コードは OP-HERON の形式。大文字のまま)。"],
  mail: { fromName: "Owen Shaw", from: "o.shaw@met-cyber.example", subject: "事後要約をもう1件", preview: "前に聞いたことは、まだ気にしています。それとは別に、4件見てほしい。", timestamp: "08/02 09:00", displayOrder: 63,
    body: ["Owenです。", "", "前に聞いたことは、まだ気にしています。それとは別に、見てほしいものがある。", "", "匿名化した事後要約を4件置きました。侵入経路ではなく、", "入ったあとに何をしたかで見比べてください。", "", "前回は、筋の通った3件に1件だけ筋の悪いのが混じっていました。", "今回は逆です。筋の悪いのは混じっていません。1件だけ、筋そのものが無い。", "", "met-aftermath (10.0.3.12)", "ssh guest@10.0.3.12", "パスワード: Met-Aftermath-2026", "", "読み取り専用です。", "", "- O. Shaw"] },
  accepted: false, completed: false, read: false, requiresMissionId: "m16-forensics",
  submit: { answer: "OP-DUNLIN", decoys: ["OP-GODWIT", "OP-CURLEW", "OP-REDSHANK"],
    successMessage: "報告を受理。OP-DUNLIN のみ、管理者相当の権限を得た後に持ち出し・実効的な永続化・改変のいずれも無い(到達可能だった機微データへのアクセス記録もなく、列挙のみ)。",
    successBanner: ["outlier : OP-DUNLIN — 権限取得後、持ち出し 0 / 改変なし / 機微データ領域へのアクセス記録なし(列挙系コマンドのみ)。cron 1件は対応側が同セッションで除去、C2 再接続なし", "basis   : 侵入後の行動。他3件は 闇市場向けの一括持ち出し / 検知回避の休眠型永続化 / ログ破壊と改ざん のいずれかで動機が読める", "status  : accepted"],
    incorrectMessage: (flag) => { const p = flag.trim().toUpperCase().replace(/^OP[-\s]?/, "OP-"); if (p === "OP-DUNLIN") return "事案コードは大文字のまま提出する(submit OP-DUNLIN)。"; if (p === "OP-GODWIT") return `${flag} は顧客データを一括で持ち出し、闇市場に流している。動機は金銭で、読める。目的が読めない1件を探す。`; if (p === "OP-CURLEW") return `${flag} は検知を避ける休眠型の永続化を残している。長期アクセスの確保が目的で、読める。目的が読めない1件を探す。`; if (p === "OP-REDSHANK") return `${flag} はログを破壊し、ポータルを改ざんしている。妨害と誇示が目的で、読める。目的が読めない1件を探す。`; return "報告値を確認できない。/srv/aftermath/ の OP-*.md 4件を「侵入後の行動」で読み比べ、全域の権限を得たのに持ち出しも破壊も再訪もない1件を submit する。"; },
    reward: 0, rewardLabel: "", successChat: { channelId: "owen", text: "OP-DUNLIN。私もそこです。……次は、こちらの手も見せます。" },
    incorrectChat: (flag) => ({ channelId: "owen", text: `${flag} は動機が見えます。侵入後の行動だけ、もう一度。` }),
  },
};

export const CHAPTER6_MISSIONS: Mission[] = [M14_WEB_INCIDENT, M15_PRIVILEGE_II, M16_FORENSICS, C03_AFTERMATH];
