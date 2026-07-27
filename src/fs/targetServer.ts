import { dir, file, VirtualFileSystem } from "./vfs";

// 追加調査ミッション「target-serverの置き土産」用。logrotate/backup.sh/apt-get updateは
// いずれも正規のメンテナンス処理。1行だけ紛れた/tmp/.cache/.update.sh(2分おきに実行、
// 隠しディレクトリ配置)が侵入者の残した永続化(C2ビーコンのような定期実行)。単一ログの
// 直読みで気づける(難易度カーブ: T1〜T3相当は複数ログの相関を要求しない)。
const CRON_LOG = `*/5 * * * * root CMD (/usr/bin/logrotate /etc/logrotate.conf)
0 3 * * * root CMD (/usr/local/bin/backup.sh)
*/2 * * * * root CMD (/tmp/.cache/.update.sh)
17 4 * * * root CMD (/usr/bin/apt-get update -qq)
`;

const HINT_TEXT = `一般ユーザー user としてログインに成功した。

ミッション2: root権限を奪取せよ。
  ヒント: このサーバーの sudo 設定には脆弱性がある。
  まずは "sudo -l" を実行し、NOPASSWD で実行できるバイナリを確認せよ。
  find のようなバイナリがNOPASSWDで許可されている場合、
  そのバイナリの機能を悪用してシェルを奪取できることがある
  (GTFOBins を思い出せ)。
`;

export function createTargetServerFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("user", [file("hint.txt", HINT_TEXT)]),
    ]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nuser:x:1000:1000:user:/home/user:/bin/bash\n"),
      dir("sudoers.d", [file("90-find", "user ALL=(root) NOPASSWD: /usr/bin/find\n")]),
    ]),
    dir("var", [
      dir("log", [
        file("auth.log", "Jul 12 09:00:00 target-server sshd[500]: Accepted password for user from 198.51.100.20 port 22 ssh2\n"),
        file("cron.log", CRON_LOG),
      ]),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
