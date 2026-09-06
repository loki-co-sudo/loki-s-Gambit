import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `ここは何のサーバーだ……？
特に説明書きは残っていない。ログを見た方が早そうだ。
`;

// Nadia の依頼 M09 SHADOW CONTACT(`shadow-contact` ミッション)用。ここに出入りする人物のうち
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

// M09 SHADOW CONTACT の Nadia 型の誘惑(`docs/14_Character_Bible/05_Nadia_Clarke.md` 5.11)用。
// 依頼完了後の successChat で「/var/backups は見た?」と一言置かれる。見るかはプレイヤー任せ。
// 中身は flavor: l0ki_ghost が前月にも別IP(185.220.101.47)から出入りしていたこと、運用者が
// それを承知で放置していることが分かるだけ。ロキが「長く活動している実在の人物」だという
// K02 LOKI の布石になるが、身元の証拠でも `45.77.12.30`(Boss2 との紐付け)の重複でもない。
// フラグにも `observeEvidence` にも一切繋がない(Ch3 に Successor Trace / Hidden 観測点は無し)。
const AUTH_LOG_ROTATED = `Jun 08 02:41:19 dropzone sshd[194]: Accepted password for l0ki_ghost from 185.220.101.47 port 39114 ssh2
Jun 08 02:44:02 dropzone sshd[194]: pam_unix(sshd:session): session closed for user l0ki_ghost
Jun 22 03:12:55 dropzone sshd[201]: Accepted password for l0ki_ghost from 185.220.101.47 port 51002 ssh2
Jun 22 03:15:30 dropzone sshd[201]: pam_unix(sshd:session): session closed for user l0ki_ghost
`;

const OPERATOR_NOTE = `またあいつか。まあ、何も壊していかないから放ってある。
消すと逆に prod のログと突き合わされて面倒だ。しばらくこのままにしておく。
`;

export function createDropzoneFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [dir("ops", [file("welcome.txt", WELCOME_TEXT)])]),
    dir("var", [
      dir("log", [file("auth.log", AUTH_LOG)]),
      dir("backups", [
        file("auth.log.1", AUTH_LOG_ROTATED),
        file("notes.txt", OPERATOR_NOTE),
      ]),
    ]),
    dir("etc", [file("passwd", "root:x:0:0:root:/root:/bin/bash\nops:x:1000:1000:ops:/home/ops:/bin/bash\n")]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
