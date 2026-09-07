import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * M15 PRIVILEGE II 用のホスト argus-hardening (10.0.2.48)。Maya (ARGUS) の顧客が
 * 外部監査に向けて用意した「ハードニング済みビルド」。監査前に SUID/SGID の攻撃面を
 * 一度レビューしてほしい、という依頼。
 *
 * 教材上の点 (`docs/03` Ch6 M15 = M06 PRIVILEGE の "II"):
 * - M06 は sudo (`sudo -l` の過剰な NOPASSWD 許可) だった。M15 は **SUID** =
 *   別の権限昇格プリミティブ。「SUID root が付いている = 危険」ではなく、
 *   「シェルに化ける / 任意ファイルを書ける / ユーザー引数を特権コマンドへ素通しする」
 *   ものだけが問題、という切り分けを踏ませる。
 * - このゲームには `find` / `ls -l` が無いため、SUID 一覧は ops の棚卸しドキュメント
 *   (`/opt/ops/suid-inventory.md`) をそのまま「find の結果 + 各エントリの由来」として読ませる。
 * - 提出解答は `/usr/local/bin/logwrap` = 前の運用担当が「便利ツール」として足した
 *   SUID root。`/var/log/app/` 配下をワイルドカードで tar にまとめており、その
 *   ディレクトリに書き込める利用者は tar のオプション注入で root 実行できる
 *   (`--checkpoint-action` 系。ドキュメントには機構だけ書き、攻撃手順の語は書かない)。
 * - デコイ:
 *   - `/usr/bin/passwd` = OS 標準の SUID root。inventory どおり通常機能に必要でシェルには化けない。
 *   - `/usr/local/bin/dbdump` = 一見あやしい社内ツールだが SGID (root ではなく dba グループ) +
 *     引数固定 (DB 名は設定ファイル、コマンドライン受け取りなし) + 実行後に権限を落とす。
 *     悪用経路は残っていない。root vs 非 root / ユーザー引数あり vs 固定 で logwrap と弁別する。
 *
 * Successor 必須 Trace / Hidden の観測点は置かない (`docs/15` §5 Ch6)。
 * ゲーム内テキストにスロット符牒 (M15 等) は出さない。
 */

const README = `argus-hardening — 監査前ハードニング済みビルドのレビュー用

- SUID/SGID の棚卸し: /opt/ops/suid-inventory.md
- ビルドの変更履歴  : /opt/ops/build-changelog.md
- 調査用アカウントです。読み取りのみ。設定・ファイルの変更はしないこと。
`;

// find の結果 + 「なぜこのビルドに載っているか」を1枚にした ops の棚卸し。
// これが M15 の On-path。logwrap の行だけが「root + ユーザー由来の引数 + ワイルドカード」。
const SUID_INVENTORY = `# SUID/SGID 棚卸し — argus-hardening (build 2026-07-29)

外部監査前の確認用。各エントリの「由来」「引数の扱い」まで含めて棚卸しした。
シェル取得・任意書き込み・特権コマンドへの引数素通しがあるものは1件だけ。

| パス                     | 権限/所有            | 由来                         | 引数の扱い                        | 備考 |
|--------------------------|---------------------|------------------------------|----------------------------------|------|
| /usr/bin/passwd          | -rwsr-xr-x root root | OS 標準 (shadow パッケージ)   | 自ユーザーのパスワードのみ変更     | 通常機能に必須。シェルには化けない |
| /usr/bin/su              | -rwsr-xr-x root root | OS 標準                       | PAM 認証を経由                    | 認証なしでは特権に移れない |
| /usr/bin/sudo            | -rwsr-xr-x root root | OS 標準                       | sudoers に従う                   | sudo 設定は別途レビュー済み・再作成 |
| /usr/bin/chsh            | -rwsr-xr-x root root | OS 標準 (util-linux)         | /etc/shells の範囲に限定          | シェル一覧の変更のみ |
| /usr/lib/dbus-1/dbus-daemon-launch-helper | -rwsr-xr-- root messagebus | OS 標準 (D-Bus) | 内部 IPC のみ | 一般利用者から直接呼べない |
| /usr/local/bin/dbdump    | -rwxr-sr-x root dba  | 監査対応で導入・レビュー済み  | 固定 (DB 名は /etc/dbdump.conf、コマンドライン受け取りなし) | SGID dba (root ではない)。ソケットを開いた後に権限を落とす |
| /usr/local/bin/logwrap   | -rwsr-xr-x root root | 前の運用担当が「便利ツール」として追加 | 出力先パスを引数で受け取り、/var/log/app/ 配下をワイルドカードで tar にまとめる | 未レビュー。/var/log/app/ は app グループ書き込み可 |

## 判断メモ
- 標準の SUID (passwd / su / sudo / chsh / dbus ヘルパ) は OS の通常機能で、
  いずれもシェル取得や任意書き込みには使えない。監査でも定型の説明で通る。
- dbdump は SGID で root 特権を持たず、引数もコマンドラインから取らないため、
  ここから特権昇格する経路は無い。
- logwrap だけが root 特権 + ユーザー由来の引数 + 書き込み可能ディレクトリの
  ワイルドカード展開、という三点が揃っている。監査で必ず指摘される。

## 提出
- 権限昇格に悪用できる SUID バイナリのパスを submit で報告すること
  (例: submit /usr/local/bin/logwrap)。
`;

const BUILD_CHANGELOG = `# build-changelog — argus-hardening

2026-07-29  ハードニング済みビルドとして再構築。
  - 不要なパッケージ/サービスを削除、既定の umask を厳格化。
  - sudo 設定を見直し、過剰な NOPASSWD 許可を削って再作成。
  - SUID/SGID は一覧を suid-inventory.md にまとめた。監査前に外部レビュー待ち。
2026-07-15  (前ビルド) 運用担当がログ集約ツール logwrap を /usr/local/bin に配置。
            SUID root。当時のレビュー記録は残っていない。
`;

const DBDUMP_CONF = `# /etc/dbdump.conf
db_name = argus_app
socket  = /run/postgresql/.s.PGSQL.5432
out_dir = /var/backups/db
# 引数はここだけ。dbdump にコマンドラインオプションは無い。
`;

export function createArgusHardeningFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("opt", [
      dir("ops", [
        file("suid-inventory.md", SUID_INVENTORY),
        file("build-changelog.md", BUILD_CHANGELOG),
      ]),
    ]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nwebadmin:x:1000:1000:webadmin:/home/webadmin:/bin/bash\ndba:x:1200:1200:dba:/var/lib/dba:/usr/sbin/nologin\n"),
      file("dbdump.conf", DBDUMP_CONF),
    ]),
    dir("var", [
      dir("log", [dir("app", [file("app.log", "2026-07-31T09:00:01Z app started\n2026-07-31T09:00:02Z ready\n")])]),
      dir("backups", [dir("db", [])]),
    ]),
    dir("home", [dir("webadmin", [file("README.txt", README)])]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
