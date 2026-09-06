import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * M10 MALWARE TRACE 用のホスト corpsec-lab (10.0.2.21)。社内セキュリティチーム(corpsec)の
 * マルウェア解析用サンドボックス。
 *
 * `/srv/samples/INC-2026-014/` に、直前の封じ込め対応で回収した `systemd-resolveu`(なりすまし
 * プロセス)の検体と、解析担当が抽出済みの strings / config / 所見をまとめてある。
 *
 * 教材上の点(`docs/03` Ch4 M10):
 * - ミッションの目的(submit): 検体のローダー系統を特定する。所見(`report.txt`)を読むと、
 *   C2 プロトコル・インポート・文字列から `hollowrun` ローダー(corpsec が「ロキ」として
 *   追っている系統)と一致する。`emberjack` / `nullforge` は候補に挙がったが不一致。
 * - Successor 必須Trace(`docs/05` Fingerprint、`src/state/successorTrace.ts`):
 *   `report.txt` の同じ本文中に「終了時、消去済みログ枠へ `keep-reversible` マーカーを
 *   書き込む」という**攻撃者の後始末の癖**が書かれている。読むと Insight が出る(観測)が、
 *   `trace keep-reversible` を打つまで `successorTrace.fingerprint` は立たない(記録)。
 *   これは On-path(submit のために必ず読むファイルの中)に置く。Hidden探索(=Off-path)
 *   ではない。
 * - Hidden マーカー(RESIDUAL 等)は Ch4・ショック前なので置かない。
 */

const README = `corpsec マルウェア解析サンドボックス

- 検体は /srv/samples/<インシデントID>/ 配下。読み取り専用。
- 実行は隔離ネットワークでのみ。この解析ホストからは実行しないこと。
- 抽出済みの strings / config と、担当者の所見(report.txt)を同梱しています。
`;

// On-path。M10 の submit（ローダー系統の特定）に必要な所見。
// 同じ本文中に Successor Fingerprint の観測マーカー `keep-reversible` がある。
const REPORT = `# 解析所見 — INC-2026-014 検体 "systemd-resolveu"

## 概要
- 検体: systemd-resolveu（正規の systemd-resolved を1文字変えたなりすまし）
- 種別: 常駐型ローダー + 小型のダウンローダ
- C2: HTTPS、証明書ピンニングあり、ビーコン間隔はジッタ付き

## 系統の特定
- インポート表・文字列・C2 ハンドシェイクの並びが、パートナー各社が
  "hollowrun" と呼んでいるローダーの既知検体と一致した。
- 初期に候補へ挙げた emberjack は C2 プロトコルが異なり不一致。
- 汎用のクライムウェア nullforge とも、暗号化ルーチンの実装が別物で不一致。
- 結論: 本検体は hollowrun 系。corpsec が「ロキ」として追っている系統。

## 特記（後始末の癖）
- 終了処理で、自作の後始末ルーチンが走る。ログを単純に削除するのではなく、
  消去した枠へ固定文字列 "keep-reversible" を書き込んで痕跡の長さを保つ。
- この "keep-reversible" マーカーは、2023 年以降パートナー各社が共有した
  複数の事案でも確認されている。ツールの既定動作ではなく、運用者の手癖。

## 提出
- ローダー系統名を submit で報告すること（例: submit hollowrun）。
`;

// 補助資料(Off-path)。Fingerprint マーカー `keep-reversible` は report.txt(On-path)側だけに
// 置き、こちらには入れない。
const STRINGS = `# strings (抜粋)
/lib/systemd/systemd-resolveu
--daemonize
resolveu.pid
Mozilla/5.0 (X11; Linux x86_64)
POST /v2/telemetry HTTP/1.1
scrub-log-slots
`;

const CONFIG = `{
  "beacon": { "interval_s": 300, "jitter_pct": 40 },
  "c2": { "host": "cdn-edge-metrics.example", "port": 443, "pin": true },
  "persistence": "cron",
  "on_exit": "scrub-log-slots"
}
`;

export function createCorpsecLabFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("srv", [
      dir("samples", [
        dir("INC-2026-014", [
          file("report.txt", REPORT),
          file("strings.txt", STRINGS),
          file("config.json", CONFIG),
        ]),
      ]),
    ]),
    dir("home", [dir("analyst", [file("README.txt", README)])]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nanalyst:x:1000:1000:analyst:/home/analyst:/bin/bash\n"),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
