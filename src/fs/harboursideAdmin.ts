import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * M04 EXPOSED REPOSITORY 用のホスト harbourside-admin (10.0.2.46)。
 *
 * Harbourside の管理画面を別の制作会社 (Pemberton Digital) が作り、デプロイ先の
 * Web ルート (/var/www/admin) にリポジトリ (.git/) ごと配置してしまっている。
 * さらにディレクトリ一覧が有効なため、`/.git/` を辿って config や logs/HEAD が読める。
 *
 * 教材上の点 (`docs/03` Ch2): 危険なのは「いま見えているソース」ではなく、変更履歴が
 * 丸ごと読めること。logs/HEAD に「config.php からパスワードを削除」というコミットが
 * 残っており、削除済みの認証情報も履歴から復元できる。提出解答は /.git。
 *
 * このミッションは kali 側から gobuster / curl で完結する (SSH は使わない)。VFS は
 * HostDef.buildFs の型と evidence.test.ts の統合ウォークのために用意しているだけで、
 * 通常プレイでは中に入らない。httpPages 側の /.git/* の内容とこの VFS を一致させてある。
 */

const README = `Harbourside 管理パネル - デプロイ用サーバー (Pemberton Digital)

- 公開は 80 番のみ。22 番はデプロイ作業用。
- /var/www/admin にチェックアウトしたものをそのまま配信しています。
- 公開前チェックの指摘があればリポジトリ側で直して再デプロイします。
`;

const INDEX_PHP = `<?php
// Harbourside 管理パネル入口。未ログインなら /login へ。
session_start();
if (empty($_SESSION['uid'])) { header('Location: /login'); exit; }
require __DIR__ . '/config.php';
`;

// 現行の config.php。認証情報は環境変数から読むよう直されている (履歴には平文が残っている)。
const CONFIG_PHP = `<?php
// DB 接続設定。認証情報は環境変数から読む (以前は直書きしていた)。
$db_host = '127.0.0.1';
$db_name = 'harbourside_admin';
$db_user = 'hs_admin';
$db_pass = getenv('HS_ADMIN_DB_PASS');
`;

const GIT_HEAD = "ref: refs/heads/main\n";

const GIT_CONFIG = `[core]
	repositoryformatversion = 0
	filemode = true
	bare = false
	logallrefupdates = true
[remote "origin"]
	url = https://git.pemberton-digital.example/harbourside/admin-panel.git
	fetch = +refs/heads/*:refs/remotes/origin/*
[branch "main"]
	remote = origin
	merge = refs/heads/main
`;

// git の reflog 形式: <old-sha> <new-sha> <name> <<email>> <unix-ts> <tz>\t<message>
const GIT_LOGS_HEAD = `0000000000000000000000000000000000000000 b7d41e6c8a2f9d05e13c7a4b0f8e2d19c6a3b5f4 Pemberton Digital <dev@pemberton-digital.example> 1720512000 +0100	commit (initial): scaffold admin panel
b7d41e6c8a2f9d05e13c7a4b0f8e2d19c6a3b5f4 c9a2f4e18d3b6c07a5e94f2b1d8c30e6a7b4d2f9 Pemberton Digital <dev@pemberton-digital.example> 1720598400 +0100	commit: wire login form to database
c9a2f4e18d3b6c07a5e94f2b1d8c30e6a7b4d2f9 e4f18a9c2d7b503e6c1a8f4b90d2e37c5a6b1d8f Pemberton Digital <dev@pemberton-digital.example> 1720684800 +0100	commit: remove hardcoded db password from config.php, read from env
`;

export function createHarboursideAdminFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("deploy", [file("README.txt", README)]),
    ]),
    dir("var", [
      dir("www", [
        dir("admin", [
          file("index.php", INDEX_PHP),
          file("config.php", CONFIG_PHP),
          dir(".git", [
            file("HEAD", GIT_HEAD),
            file("config", GIT_CONFIG),
            file("description", "Unnamed repository; edit this file 'description' to name the repository.\n"),
            dir("logs", [file("HEAD", GIT_LOGS_HEAD)]),
            dir("refs", [dir("heads", [file("main", "e4f18a9c2d7b503e6c1a8f4b90d2e37c5a6b1d8f\n")])]),
          ]),
        ]),
      ]),
    ]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\ndeploy:x:1000:1000:deploy:/home/deploy:/bin/bash\n"),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
