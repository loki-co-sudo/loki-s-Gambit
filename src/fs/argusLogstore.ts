import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * M16 FORENSICS 用のホスト argus-logstore (10.0.2.49)。Maya (ARGUS) が顧客サイトの
 * ログを長期保管している集約サーバ。M14 で webshell を特定したあと、侵入者の行動
 * 時系列を作る過程で「認証ログだけ辻褄が合わない」という相談。
 *
 * 教材上の点 (`docs/15` Ch6 M16 = ログ改ざんの検出):
 * - 侵入経路は M14 の続き。webshell (HTTP) 経由で webadmin の authorized_keys に鍵を
 *   追加し、そのまま SSH ログイン。auth.log に出るのは `Accepted publickey` +
 *   `session opened`。攻撃者はこの 1 時間ぶんの flat file を編集して消した。
 * - 消し忘れたクロスリファレンスが wtmp.txt (`last` 出力)。同じセッションがバイナリ
 *   側には残っている = flat file だけが改ざんされた、と 2 ソースで確定できる。
 * - タンパー機構: hourly セグメントは元サーバ (argus-webhost) 側で「閉じた時点」で
 *   sha256 化され、後続バッチで集約サーバへ送られる。攻撃者は「閉じてから送るまで」の
 *   間に元サーバ上のファイルを編集した。integrity-manifest.md の当該行が検証 FAIL、
 *   以降ハッシュ鎖が非連結になる。
 * - submit 対象は差し替えられたログセグメントの識別子 `auth.log-2026072703`
 *   (`<ログ名>-<YYYYMMDDHH>`)。解答/デコイ 3 種は manifest と notes に literal で出る。
 * - デコイ:
 *   - `access.log-2026072703` = 同じ時間帯の access.log セグメント。webshell への POST を
 *     記録した側で、行数・sha256 とも manifest と一致。改ざんされていない。
 *   - `auth.log-2026072621` = 前日夜、無関係な総当たり (invalid user admin / 45.9.148.30) を
 *     記録しただけのセグメント。Failed password が並んで一見あやしいが、行数・sha256 とも一致。
 *   改ざんあり vs 改ざんなし / 検証 FAIL + 鎖断絶 vs 検証 OK で弁別する (M15 の dbdump と同型)。
 * - このゲームに `find` / `ls -l` / タイムスタンプ表示が無いため、完全性台帳と解析メモを
 *   そのまま読ませる (M10/M11/M13/M15 の cat-doc-submit パターン)。
 * - 攻撃手順の語 (authorized_keys への鍵追加など) は NPC ドキュメントには書かず banner
 *   のみで説明する (`docs/16`「NPC は正解を先に説明しない」)。
 * - Successor 必須 Trace / Hidden の観測点は置かない (`docs/15` §5 Ch6)。時間跳躍・ショック・
 *   corpsec には一切触れない。ゲーム内テキストにスロット符牒 (M16 等) は出さない。
 */

const HOME_README = `argus-logstore — 顧客ログの集約・長期保管

- 保管パス: /srv/logs/<顧客ホスト名>/
- 今回の対象: /srv/logs/argus-webhost/ (README.txt に一覧)
- 調査用アカウントです。読み取りのみ。
`;

const LOGS_README = `# /srv/logs/argus-webhost/

argus-webhost (顧客の公開サイト) から集約した認証まわりのログ。

- auth.log               … 集約した認証ログ (フラットファイル)
- wtmp.txt               … 元サーバの \`last\` 出力を書き出したもの
- integrity-manifest.md  … 1 時間ごとのセグメントの記録行数 / sha256 / 検証結果 / ハッシュ鎖
- forensics-notes.md     … ここまでの解析メモ

アクセスログ本体 (nginx access.log) は argus-webhost 側で保全済み。今回の対象は
「認証ログが集約前に差し替えられていないか」の確認。
`;

// 27/Jul 03:00-04:00 の間だけ行が薄い。02:52 の次がいきなり 04:07 に飛ぶ。
// webshell 経由で鍵を追加 → SSH ログインした痕跡 (Accepted publickey / session opened) が
// このセグメントから抜いてある。26/Jul 21 時台の Failed password 連発は無関係の総当たり。
const AUTH_LOG = `Jul 26 19:30:01 web CRON[20411]: pam_unix(cron:session): session opened for user webadmin by (uid=0)
Jul 26 19:30:01 web CRON[20411]: pam_unix(cron:session): session closed for user webadmin
Jul 26 20:17:44 web sudo:  webadmin : TTY=pts/0 ; PWD=/home/webadmin ; USER=root ; COMMAND=/usr/bin/systemctl restart php8.2-fpm
Jul 26 20:17:44 web sudo: pam_unix(sudo:session): session opened for user root by webadmin(uid=1000)
Jul 26 20:17:45 web sudo: pam_unix(sudo:session): session closed for user root
Jul 26 21:03:12 web sshd[21990]: Failed password for invalid user admin from 45.9.148.30 port 51014 ssh2
Jul 26 21:03:15 web sshd[21992]: Failed password for invalid user admin from 45.9.148.30 port 51020 ssh2
Jul 26 21:03:19 web sshd[21994]: Failed password for invalid user admin from 45.9.148.30 port 51028 ssh2
Jul 26 21:03:23 web sshd[21996]: Failed password for invalid user support from 45.9.148.30 port 51033 ssh2
Jul 26 21:03:27 web sshd[21998]: Failed password for invalid user support from 45.9.148.30 port 51041 ssh2
Jul 26 21:03:31 web sshd[22000]: Failed password for invalid user oracle from 45.9.148.30 port 51050 ssh2
Jul 26 21:03:35 web sshd[22002]: Failed password for invalid user postgres from 45.9.148.30 port 51066 ssh2
Jul 26 21:03:39 web sshd[22004]: Failed password for root from 45.9.148.30 port 51074 ssh2
Jul 26 21:03:44 web sshd[22006]: Disconnected from invalid user admin 45.9.148.30 port 51081 [preauth]
Jul 26 23:59:01 web CRON[22740]: pam_unix(cron:session): session opened for user webadmin by (uid=0)
Jul 26 23:59:01 web CRON[22740]: pam_unix(cron:session): session closed for user webadmin
Jul 27 01:14:07 web systemd-logind[701]: New session 812 of user webadmin.
Jul 27 01:14:07 web sshd[23110]: Accepted password for webadmin from 92.40.170.3 port 47722 ssh2
Jul 27 01:38:52 web sshd[23110]: pam_unix(sshd:session): session closed for user webadmin
Jul 27 02:52:41 web CRON[23540]: pam_unix(cron:session): session opened for user webadmin by (uid=0)
Jul 27 02:52:41 web CRON[23540]: pam_unix(cron:session): session closed for user webadmin
Jul 27 04:07:15 web CRON[23980]: pam_unix(cron:session): session opened for user webadmin by (uid=0)
Jul 27 04:07:15 web CRON[23980]: pam_unix(cron:session): session closed for user webadmin
Jul 27 06:25:03 web sshd[24455]: Accepted password for webadmin from 92.40.170.3 port 49881 ssh2
Jul 27 06:25:03 web systemd-logind[701]: New session 820 of user webadmin.
Jul 27 07:11:19 web sshd[24455]: pam_unix(sshd:session): session closed for user webadmin
Jul 27 23:59:01 web CRON[26120]: pam_unix(cron:session): session opened for user webadmin by (uid=0)
Jul 27 23:59:01 web CRON[26120]: pam_unix(cron:session): session closed for user webadmin
Jul 28 09:03:37 web sshd[27709]: Accepted password for webadmin from 92.40.170.3 port 52210 ssh2
Jul 28 09:03:37 web systemd-logind[701]: New session 841 of user webadmin.
`;

// 元サーバの `last` 出力。27/Jul 03:25-04:58 の webadmin セッション (203.0.113.42) が
// バイナリ側には残っている = auth.log からだけ抜かれた、という決め手。
const WTMP_TXT = `webadmin pts/0        92.40.170.3      Tue Jul 28 09:03   still logged in
webadmin pts/0        92.40.170.3      Mon Jul 27 06:25 - 07:11  (00:46)
webadmin pts/1        203.0.113.42     Mon Jul 27 03:25 - 04:58  (01:33)
webadmin pts/0        92.40.170.3      Mon Jul 27 01:14 - 01:38  (00:24)
reboot   system boot  6.1.0-21-amd64   Sat Jul 25 08:00   still running

wtmp begins Sat Jul 25 08:00:11 2026
`;

// 1 時間ごとのセグメント台帳。行数 / sha256(先頭) / 検証 / ハッシュ鎖の連結。
// auth.log-2026072703 だけ 記録47 に対し 実体0(まるごと削除)、検証 FAIL、以降 chain が BROKEN のまま。
const INTEGRITY_MANIFEST = `# integrity-manifest — argus-webhost 認証ログ

各 hourly セグメントは元サーバで「閉じた時点」に sha256 を採り、後続バッチで集約。
chain はひとつ前のセグメントの sha256 を含めて鎖にしている。1 か所切れると、
以降は再連結しない (BROKEN が続く)。

| セグメント              | 記録行数 | 実体行数 | sha256(先頭)   | 検証 | chain  |
|------------------------|---------|---------|---------------|------|--------|
| auth.log-2026072618    | 41      | 41      | 3f9a1c..      | OK   | linked |
| auth.log-2026072621    | 63      | 63      | b7e044..      | OK   | linked |
| auth.log-2026072623    | 12      | 12      | 90c2af..      | OK   | linked |
| auth.log-2026072701    | 28      | 28      | 5d1b7e..      | OK   | linked |
| auth.log-2026072702    | 19      | 19      | a4402c..      | OK   | linked |
| auth.log-2026072703    | 47      | 0       | c81f30..      | FAIL | BROKEN |
| auth.log-2026072704    | 21      | 21      | 77aa9d..      | OK   | BROKEN |
| auth.log-2026072706    | 33      | 33      | 12ff8b..      | OK   | BROKEN |
| access.log-2026072703  | 214     | 214     | e0937a..      | OK   | linked |
| access.log-2026072704  | 188     | 188     | 44b1c2..      | OK   | linked |

## 読み方
- 検証 FAIL = 記録行数と実体行数、または sha256 が一致しない。
- chain が linked から BROKEN に変わった最初のセグメント = 鎖が切られた箇所。
  そこから後ろは検証 OK でも BROKEN のまま (再連結しない)。
- access.log 側の同時間帯セグメントは linked のまま。
`;

// ON-path。ここまでの解析。攻撃手順の語は書かず「どのセグメントが差し替えられたか」まで。
const FORENSICS_NOTES = `# forensics-notes — argus-webhost 認証ログの真正性

## 分かっていること
- 先日の調査で、27/Jul 03 時台に webshell 経由で webadmin のログイン鍵が
  1 つ増やされた痕跡が argus-webhost 側で確認済み。
- その直後の SSH ログインが auth.log に出ているはずだが、27/Jul 03:00-04:00 の
  セグメント (auth.log-2026072703) は integrity-manifest で 記録 47 行に対し
  実体 0 行 (まるごと削除)、検証 FAIL。auth.log 本体でも 02:52 の次が 04:07 に飛んでいる。
- integrity-manifest では auth.log-2026072703 で chain が linked → BROKEN に変わり、
  以降 (auth.log-2026072704, ...) は検証 OK でも BROKEN のまま。鎖が切られたのは
  この 1 セグメント。
- wtmp.txt (元サーバの last 出力) には webadmin の 203.0.113.42 からの
  03:25-04:58 のセッションが残っている。フラットファイル (auth.log) からだけ
  該当時間帯が抜かれ、バイナリ側は消し忘れている。

## 対象外
- access.log-2026072703 … 同じ時間帯の access.log。webshell への POST を記録した側で、
  記録行数・sha256 とも一致。chain も linked。改ざんされていない。
- auth.log-2026072621 … 前日 21 時台。invalid user admin / support への Failed password が
  45.9.148.30 から連続するが、記録行数 (63) も sha256 も一致。無関係な総当たりを
  記録しただけで、触られていない。

## タンパー機構
hourly セグメントは argus-webhost 側で「閉じた時点」に sha256 化され、後続バッチで
集約サーバへ送られる。閉じてから送るまでの間に、元サーバ上のファイルが編集された。
集約サーバ側のログは読み取り専用なので、差し替えは元サーバで起きている。

## 提出
検証 FAIL かつ以降のハッシュ鎖が再連結していないセグメントの識別子を報告する。
(形式: submit <ログ名>-<YYYYMMDDHH>)
`;

export function createArgusLogstoreFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("srv", [
      dir("logs", [
        dir("argus-webhost", [
          file("README.txt", LOGS_README),
          file("auth.log", AUTH_LOG),
          file("wtmp.txt", WTMP_TXT),
          file("integrity-manifest.md", INTEGRITY_MANIFEST),
          file("forensics-notes.md", FORENSICS_NOTES),
        ]),
      ]),
    ]),
    dir("etc", [
      file(
        "passwd",
        "root:x:0:0:root:/root:/bin/bash\nwebadmin:x:1000:1000:webadmin:/home/webadmin:/bin/bash\n",
      ),
    ]),
    dir("home", [dir("webadmin", [file("README.txt", HOME_README)])]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
