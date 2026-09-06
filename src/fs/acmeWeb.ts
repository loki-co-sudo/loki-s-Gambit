import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * M02 OPEN PORT 用のホスト acme-web (10.0.2.45)。
 *
 * 教材上のポイントは「open port != vulnerability」(`docs/03` Ch1)。
 * nmap では 22/ssh・80/http に加えて 3306/mysql が開いて見える。SSH で入って
 * 設定を突き合わせると:
 *   - /etc/mysql/mariadb.conf.d/50-server.cnf の bind-address が 0.0.0.0
 *     (全インターフェースで待ち受け = LAN 内のどこからでも 3306 に接続できる)
 *   - アプリ (app/config.php) は DB を 127.0.0.1 経由でしか使っていない
 * つまり 3306 をネットワークへ露出する必要がない。ただし「ポートが開いていること」
 * 自体が脆弱性なのではなく、ローカル専用で足りるサービスを外部インターフェースに
 * 晒している設定が問題、という切り分けを踏ませる。提出解答は 3306。
 */

const README = `ACME 在庫管理 Web アプリ - 運用メモ

- 公開しているのは 80 番 (Web) だけ。SSH(22) は運用保守用。
- データベース (MariaDB) は同じサーバー上で動かしていて、アプリからは
  localhost 経由で使う。外部の DB は使っていない。
- 調査は調査だけ。設定の変更はしないこと。気づいた点は submit <値> で報告。

(先週デプロイした田口です。3306 がスキャンで見えるって連絡もらったけど、
 アプリはローカルからしか触ってないはず。時間あるとき見といてください。)
`;

const APP_CONFIG = `<?php
// ACME 在庫管理 - DB 接続設定
$DB_HOST = "127.0.0.1";   // 同一サーバー上の MariaDB
$DB_PORT = 3306;
$DB_NAME = "acme_inventory";
$DB_USER = "acme_app";
// アプリは常にローカルの MariaDB へ接続する。リモートの DB は使用しない。
`;

const MARIADB_CNF = `[mysqld]
user            = mysql
pid-file        = /run/mysqld/mysqld.pid
socket          = /run/mysqld/mysqld.sock
port            = 3306
datadir         = /var/lib/mysql
# 全インターフェースで待ち受ける設定。LAN 内のどのホストからでも 3306 に接続できる状態。
bind-address    = 0.0.0.0
`;

const MYSQL_ERROR_LOG = `2026-07-13  6:01:58 0 [Note] Starting MariaDB 10.11.6-MariaDB source revision as process 812
2026-07-13  6:01:59 0 [Note] Server socket created on IP: '0.0.0.0'.
2026-07-13  6:01:59 0 [Note] /usr/sbin/mariadbd: ready for connections.
Version: '10.11.6-MariaDB'  socket: '/run/mysqld/mysqld.sock'  port: 3306
`;

const NGINX_SITE = `server {
    listen 80;
    server_name acme-inventory.local;
    root /var/www/acme;
    # 社内在庫アプリ。DB へはアプリ内部から localhost 経由でのみアクセスする。
}
`;

const AUTH_LOG = `Jul 13 05:40:11 acme-web sshd[701]: Accepted password for user from 10.0.2.10 port 52210 ssh2
Jul 13 05:40:11 acme-web sshd[701]: pam_unix(sshd:session): session opened for user user by (uid=0)
`;

export function createAcmeWebFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("user", [
        file("README.txt", README),
        dir("app", [file("config.php", APP_CONFIG)]),
      ]),
    ]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nuser:x:1000:1000:user:/home/user:/bin/bash\n"),
      dir("mysql", [
        dir("mariadb.conf.d", [file("50-server.cnf", MARIADB_CNF)]),
      ]),
      dir("nginx", [
        dir("sites-enabled", [file("acme", NGINX_SITE)]),
      ]),
    ]),
    dir("var", [
      dir("log", [
        file("auth.log", AUTH_LOG),
        dir("mysql", [file("error.log", MYSQL_ERROR_LOG)]),
      ]),
      dir("www", [dir("acme", [file("index.php", "<?php require __DIR__ . '/../app/config.php';")])]),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
