import { dir, file, VirtualFileSystem } from "./vfs";

const README = `よう、また頼みたいことがある。
前の会社を辞めた時、何台かのPCのバックアップをこのサーバーに丸ごと放り込んだんだが、
どこに何を置いたか自分でもよく覚えていない。

archive/ の中に、当時使ってた3台ぶんのバックアップがそのまま残っている。
中身を掘っていくと、引き継ぎに関するメモがどこかにあるはずだ。

基本の使い方(忘れてたら):
  pwd         今どこにいるか確認する
  ls          今いる場所の中身を見る
  cd <名前>   移動する(cd .. で1つ上に戻れる)
  cat <名前>  ファイルの中身を表示する
`;

const OLD_GAME_SAVE = "SAVEDATA v1.2\nlevel=14\ngold=8820\n(ゲームのセーブデータ、関係なさそう)";
const RESUME_DRAFT = "職務経歴書(下書き)\n2019年入社。特に何も書いていない。\n(関係なさそう)";
const SIDE_PROJECT_NOTES = "サイドプロジェクトのメモ書き。ロゴ案とドメイン名の候補だけ。\n(関係なさそう)";
const MISC_RANDOM = "買い物リスト: 牛乳、卵、パン\n(関係なさそう)";
const INVOICE_2020 = "請求書 #2020-114\n金額: £45.00\n(関係なさそう)";

const HANDOVER_KEYWORD = "legacy-admin-2021";

const HANDOVER_NOTES = `引き継ぎメモ(2021年、最後の職場にて)

このPCの中身じゃなく、サーバー本体(このマシン)の /srv/backups に、
歴代の設定ファイルをまとめて置いてきた。年度別のフォルダが山ほどあって、
1つずつ cat で確認するのは正直つらい量だ。

こういう時は、フォルダ配下を丸ごとキーワードで検索できるコマンドがある:
  grep -r <キーワード> <フォルダ>

"HANDOVER"を含むファイルを探してみてくれ。見つけたファイルの
中身を cat で確認し、書いてある値をそのまま submit すればいい。
`;

function dummyBackupYear(year: number, content: string): ReturnType<typeof dir> {
  return dir(String(year), [dir("config", [file("settings.txt", content)])]);
}

const HANDOVER_FILE_CONTENT = `# 最終設定バックアップ(2021年)
service = legacy-admin-portal
status = decommissioned
HANDOVER: ${HANDOVER_KEYWORD}
`;

export function createOliverArchiveFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("user", [
        file("README.txt", README),
        dir("archive", [
          dir("2019-laptop", [
            dir("Desktop", [file("old-game-save.txt", OLD_GAME_SAVE)]),
            dir("Documents", [
              file("resume-draft.txt", RESUME_DRAFT),
              dir("projects", [dir("side-project-x", [file("notes.txt", SIDE_PROJECT_NOTES)])]),
            ]),
          ]),
          dir("2020-laptop", [
            dir("Documents", [dir("misc", [file("random.txt", MISC_RANDOM)])]),
            dir("Downloads", [file("invoice_2020.txt", INVOICE_2020)]),
          ]),
          dir("2021-desktop", [dir("home", [dir("docs", [file("handover-notes.txt", HANDOVER_NOTES)])])]),
        ]),
      ]),
    ]),
    dir("srv", [
      dir("backups", [
        dummyBackupYear(2013, "# 設定バックアップ(2013年)\nservice = old-intranet\nstatus = decommissioned\n"),
        dummyBackupYear(2014, "# 設定バックアップ(2014年)\nservice = mail-relay-v1\nstatus = decommissioned\n"),
        dummyBackupYear(2015, "# 設定バックアップ(2015年)\nservice = file-share\nstatus = decommissioned\n"),
        dummyBackupYear(2016, "# 設定バックアップ(2016年)\nservice = printer-server\nstatus = decommissioned\n"),
        dummyBackupYear(2017, "# 設定バックアップ(2017年)\nservice = wiki-old\nstatus = decommissioned\n"),
        dummyBackupYear(2018, "# 設定バックアップ(2018年)\nservice = vpn-gateway-v1\nstatus = decommissioned\n"),
        dummyBackupYear(2019, "# 設定バックアップ(2019年)\nservice = backup-scheduler\nstatus = decommissioned\n"),
        dummyBackupYear(2020, "# 設定バックアップ(2020年)\nservice = monitoring-agent\nstatus = decommissioned\n"),
        dir("2021", [dir("config", [file("settings.txt", HANDOVER_FILE_CONTENT)])]),
        dummyBackupYear(2022, "# 設定バックアップ(2022年)\nservice = ticketing-system\nstatus = decommissioned\n"),
      ]),
    ]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nuser:x:1000:1000:user:/home/user:/bin/bash\n"),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
