import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `テスト環境。本番公開前なので外部からはまだ見えない。データは全部ダミー。

基本の使い方(引き継ぎ用メモ):
  ls          今いる場所にあるファイル・フォルダの一覧を見る
  cd <名前>   フォルダに移動する(cd .. で1つ上に戻れる)
  cat <名前>  ファイルの中身を表示する

サイトの設定は config フォルダに入れてある。
`;

const SITE_CONF = `# Harbourside Goods - ネット販売サイト 設定ファイル(テスト環境)
site_name = harbourside-goods
admin_user = admin
admin_password = letmein123
maintenance_mode = off
`;

export function createPracticeServerFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("user", [
        file("welcome.txt", WELCOME_TEXT),
        dir("config", [file("site.conf", SITE_CONF)]),
      ]),
    ]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nuser:x:1000:1000:user:/home/user:/bin/bash\n"),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
