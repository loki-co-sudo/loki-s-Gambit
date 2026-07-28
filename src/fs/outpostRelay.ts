import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `ここが何のサーバーかは分からない。
gobusterで表を洗ってみた方が早そうだ。
`;

// バイト連鎖ミッション段階4「VPN/踏み台へのアクセス確立」用(design memo「バイト連鎖ミッションの
// 段階設計」参照)。段階3(meridian-hr)で割り出したパスワードを使い回してこのホストにSSH接続し、
// 内部から軽く疎通確認を行う想定。10.0.9.0/24が「政府系/防衛関連の資産」(段階7で初めて正体が
// 判明する標的)への足がかりになる、モザイクの一片。
const INTERNAL_ROUTES = `# outpost-relay internal routing table (staff用メモ)
default via 10.0.4.1 dev eth0
10.0.4.0/24 dev eth0 (このゲートウェイ自身のセグメント)
10.0.9.0/24 via 10.0.4.1 dev vpn0 (制限区画 — Thornbury restricted network、staffの通常権限では中身は見えない)
`;

export function createOutpostRelayFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("staff", [
        file("welcome.txt", WELCOME_TEXT),
        dir("network", [file("routes.txt", INTERNAL_ROUTES)]),
      ]),
    ]),
    dir("etc", [file("passwd", "root:x:0:0:root:/root:/bin/bash\nstaff:x:1000:1000:staff:/home/staff:/bin/bash\n")]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
