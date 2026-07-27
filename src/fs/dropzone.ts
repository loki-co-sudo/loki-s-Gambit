import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `ここは何のサーバーだ……？
特に説明書きは残っていない。ログを見た方が早そうだ。
`;

// shadow-net側の依頼(「情報屋のサーバー」ミッション)用。ここに出入りする人物のうち
// l0ki_ghostだけが、他の利用者(内部IP 172.16.4.9からの定常アクセス)と違い、
// 外部IP(45.77.12.30)から深夜にログインしている。単一ログの直読みで気づける
// (難易度カーブ: T1〜T3相当は複数ログの相関を要求しない)。
const AUTH_LOG = `Jul 13 21:02:11 dropzone sshd[220]: Accepted password for support from 172.16.4.9 port 51121 ssh2
Jul 13 21:02:40 dropzone sshd[220]: pam_unix(sshd:session): session closed for user support
Jul 13 23:47:58 dropzone sshd[221]: Accepted password for shadowfax from 172.16.4.9 port 51188 ssh2
Jul 13 23:50:12 dropzone sshd[221]: pam_unix(sshd:session): session closed for user shadowfax
Jul 14 01:15:03 dropzone sshd[222]: Accepted password for l0ki_ghost from 45.77.12.30 port 40410 ssh2
Jul 14 01:15:40 dropzone sshd[222]: pam_unix(sshd:session): session closed for user l0ki_ghost
Jul 14 08:03:21 dropzone sshd[223]: Accepted password for support from 172.16.4.9 port 51290 ssh2
`;

export function createDropzoneFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [dir("ops", [file("welcome.txt", WELCOME_TEXT)])]),
    dir("var", [dir("log", [file("auth.log", AUTH_LOG)])]),
    dir("etc", [file("passwd", "root:x:0:0:root:/root:/bin/bash\nops:x:1000:1000:ops:/home/ops:/bin/bash\n")]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
