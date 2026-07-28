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

// バイト連鎖ミッション段階5「設定バックアップの持ち出し」用(2026-07-28新設)。制限区画
// (10.0.9.0/24)自体はstaffの通常権限では中身が見えないため、この消し忘れメモが
// 別ホスト(tds-vault、10.0.9.5)への足がかりになる。「本来は都度申請のはずが使い回している」
// という、ここまで繰り返してきたパスワード使い回しの弱点と同じ現実の脆弱性パターン。
const VAULT_ACCESS_NOTE = `# 一時メモ、消し忘れ
制限区画(10.0.9.0/24)側のバックアップ用アカウント:
  host: 10.0.9.5 (tds-vault)
  user: custodian
  pass: Archive2019
本当は都度申請のはずだが、面倒なので使い回している。
`;

export function createOutpostRelayFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("staff", [
        file("welcome.txt", WELCOME_TEXT),
        dir("network", [file("routes.txt", INTERNAL_ROUTES)]),
        dir("vault", [file("access-note.txt", VAULT_ACCESS_NOTE)]),
      ]),
    ]),
    dir("etc", [file("passwd", "root:x:0:0:root:/root:/bin/bash\nstaff:x:1000:1000:staff:/home/staff:/bin/bash\n")]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
