import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `Thornbury Defence Systems — restricted archive node
このマシンの存在は社外に漏らさないこと。
`;

// バイト連鎖ミッション段階5「設定バックアップの持ち出し」用(design memo「バイト連鎖
// ミッションの段階設計」参照)。一式をそのまま送るだけならmanifest.txtとfirewall.confの
// asset tagだけで足りるが、backups/の中身まで検めたプレイヤーだけが.archive_notes(trueエンドの
// キーアイテム)に気づける設計にしてある。
const MANIFEST = `# export manifest — 監査用スナップショット
以下を一式としてまとめて回収し、そのまま送ること(中身の改変不可):
  - configs/
  - certs/
  - backups/

回収確認のため、firewall.conf記載のasset tagを報告すること。
`;

const FIREWALL_CONF = `# firewall.conf (thornbury restricted segment)
asset-tag: TDS-VAULT-0417
zone: internal-restricted
default-policy: deny
allow: 10.0.4.0/24 -> 22/tcp (maintenance)
`;

const NETWORK_CONF = `# network.conf
segment: 10.0.9.0/24
gateway: 10.0.9.1
notes: no external routing, VPN-only reachability
`;

const SERVER_CRT = `-----BEGIN CERTIFICATE-----
(redacted, internal CA)
-----END CERTIFICATE-----
`;

const BACKUP_JUN = `# db-2026-06.bak (binary content omitted in this snapshot view)
checksum: 4f21a9c8e0...
`;

const BACKUP_JUL = `# db-2026-07.bak (binary content omitted in this snapshot view)
checksum: 9c30e17ab2...
`;

// trueエンドのキーアイテム本体。「自分=ロキ」への断定はまださせず、後で読み返すと意味が
// 分かる程度の情報に留めてある(design memo「二面性の示唆タイミング・強度」の強度カーブ通り)。
const ARCHIVE_NOTES = `# internal maintenance note — exclude from client-facing export
#
# legacy tag left on this segment's backup job, predates our acquisition
# of the asset: owner field still reads project "GAMBIT" (subject 04).
# no subject 01-03 records found in this archive; likely purged upstream.
# not worth correcting, leave as-is for now.
`;

// バイト連鎖ミッション段階6「監視エージェントの設置」用。防御パートで根絶する側だった
// 永続化を、今度は自分が仕込む側になる(design memo「バイト連鎖ミッションの段階設計」段階6参照)。
const AGENT_BRIEF = `# agent-brief.txt
継続監視の軽量エージェントを常駐させたい。アップデートを楽にしたいだけ。

インストール手順:
  1. /usr/local/bin/watch-agent --install --token=<token> を実行
  2. crontab に */5 * * * * /usr/local/bin/watch-agent --sync を登録(常駐化)

発行済みインストールトークン: AGENT-88F1-SYNC
`;

// バイト連鎖ミッション段階7「最終依頼」用。政府系/防衛関連の資産(Thornbury Defence Systems)
// への恒久アクセス一式だった、と初めて明示される標的の正体(design memo段階7参照)。
const FINAL_MANIFEST = `# final package manifest — internal use only
asset: Thornbury Defence Systems — restricted network access bundle
contents: network topology, staff credentials, configuration set, persistent access point
package code: PKG-7734-COMPLETE
status: ready for handoff
`;

export function createTdsVaultFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("custodian", [
        file("welcome.txt", WELCOME_TEXT),
        dir("vault", [
          file("manifest.txt", MANIFEST),
          file("agent-brief.txt", AGENT_BRIEF),
          file("final-manifest.txt", FINAL_MANIFEST),
          dir("configs", [file("firewall.conf", FIREWALL_CONF), file("network.conf", NETWORK_CONF)]),
          dir("certs", [file("server.crt", SERVER_CRT)]),
          dir("backups", [
            file("db-2026-06.bak", BACKUP_JUN),
            file("db-2026-07.bak", BACKUP_JUL),
            file(".archive_notes", ARCHIVE_NOTES),
          ]),
        ]),
      ]),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
