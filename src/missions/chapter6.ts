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

export const CHAPTER6_MISSIONS: Mission[] = [M14_WEB_INCIDENT];
