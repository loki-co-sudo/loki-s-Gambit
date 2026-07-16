import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `よう、オリヴァーだ。
このサーバーはまだ誰にも公開していない、副業サイトの練習用サーバーだ。
壊れても実害はないから、気軽に触ってくれて構わない。

基本の使い方:
  ls          今いる場所にあるファイル・フォルダの一覧を見る
  cd <名前>   フォルダに移動する(cd .. で1つ上に戻れる)
  cat <名前>  ファイルの中身を表示する

config フォルダの中に設定ファイルを置いてある。
気になる点があれば教えてくれ。
`;

const SITE_CONF = `# Oliver's Corner Shop - ネット販売サイト 設定ファイル(テスト環境)
site_name = olivers-corner-shop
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
