import { dir, file, VirtualFileSystem } from "./vfs";

const AUTH_LOG = `Jul 12 02:14:01 webserver sshd[1023]: Failed password for invalid user admin from 192.168.1.100 port 51422 ssh2
Jul 12 02:14:05 webserver sshd[1023]: Failed password for invalid user admin from 192.168.1.100 port 51430 ssh2
Jul 12 02:14:12 webserver sshd[1024]: Failed password for root from 192.168.1.100 port 51502 ssh2
Jul 12 02:14:20 webserver sshd[1024]: Accepted password for root from 192.168.1.100 port 51502 ssh2
Jul 12 02:14:20 webserver sshd[1024]: pam_unix(sshd:session): session opened for user root by (uid=0)
Jul 12 02:15:44 webserver sudo:    root : TTY=pts/0 ; PWD=/root ; USER=root ; COMMAND=/usr/bin/cat /etc/shadow
Jul 12 06:02:11 webserver sshd[1090]: Failed password for invalid user test from 203.0.113.55 port 40011 ssh2
Jul 12 06:02:15 webserver sshd[1090]: Connection closed by 203.0.113.55 port 40011 [preauth]
`;

const SYSLOG = `Jul 12 02:00:01 webserver CRON[900]: (root) CMD (/usr/bin/logrotate /etc/logrotate.conf)
Jul 12 02:14:20 webserver systemd-logind[512]: New session 7 of user root.
Jul 12 03:30:00 webserver kernel: [UFW BLOCK] IN=eth0 OUT= SRC=203.0.113.55 DST=10.0.2.15 PROTO=TCP
Jul 12 07:00:00 webserver CRON[1200]: (root) CMD (/usr/bin/logrotate /etc/logrotate.conf)
`;

const HINT_TEXT = `ようこそ、新人ハッカー。

ミッション1: /var/log/auth.log を解析し、不正アクセス元のIPを特定せよ。
  ヒント: grep コマンドで "Failed password" を含む行を絞り込め。
  IPを特定したら submit <IP> で報告すること。

このサーバーへの侵入に成功したら、sudo -l を実行して
自分の権限で何が実行できるか確認してみるといい。
`;

export function createInitialFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("user", [
        file("hint.txt", HINT_TEXT),
      ]),
    ]),
    dir("var", [
      dir("log", [
        file("auth.log", AUTH_LOG),
        file("syslog", SYSLOG),
      ]),
    ]),
    dir("bin", [
      file("ls", ""),
      file("cd", ""),
      file("cat", ""),
      file("grep", ""),
      file("nmap", ""),
      file("ssh", ""),
      file("sudo", ""),
    ]),
    dir("etc", [
      file("sudoers", "root ALL=(ALL:ALL) ALL\n#includedir /etc/sudoers.d\n"),
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nuser:x:1000:1000:user:/home/user:/bin/bash\n"),
    ]),
    dir("root", []),
    dir("usr", [
      dir("share", [
        dir("wordlists", [
          file(
            "rockyou-mini.txt",
            ["123456", "password", "letmein", "qwerty123", "Summer2024!", "dragon2024"].join("\n") + "\n",
          ),
        ]),
      ]),
    ]),
  ]);

  return new VirtualFileSystem(root);
}
