import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * M11 CAT AND MOUSE 用のホスト corpsec-netint (10.0.2.22)。社内セキュリティチーム(corpsec)が
 * 運用するネットワークインテリジェンス基盤(passive DNS + netflow + TLS メタデータの集約)。
 *
 * `/srv/netint/loki/` に、先の解析で系統を特定した検体の C2(cdn-edge-metrics.example)を
 * 数ヶ月にわたって受動観測したデータをまとめてある。
 *
 * 教材上の点(`docs/03` Ch4 M11 / `docs/05` Infrastructure):
 * - ミッションの目的(submit): C2 の出口 IP は観測窓ごとにほぼ総入れ替えされる。しかし
 *   4つの観測窓すべてで「最後から2番目のホップ」だけが不変で、同一の自己署名証明書を
 *   提示している。corpsec はこの不変の中継点を台帳名 `greyferry` として追跡している。
 *   提出解答は `greyferry`。出口 IP(観測窓ごとに変わる)はデコイ。
 *   → 「出口 IP だけでは物理的位置に届かない」(`docs/05` Infrastructure)を体感させる。
 * - Successor 必須Trace(`docs/05` Infrastructure、`src/state/successorTrace.ts`):
 *   `relay-path.md` の同じ本文中に「出口は総入れ替えされるのに、この中継点だけは
 *   2023 年以降の複数回の経路再構成を跨いで使い回されている」という記述があり、corpsec は
 *   これを `static-second-hop` として台帳化している。読むと Insight が出る(観測)が、
 *   `trace static-second-hop` を打つまで `successorTrace.infrastructure` は立たない(記録)。
 *   これは On-path(submit のために必ず読むファイルの中)に置く。Hidden探索(Off-path)ではない。
 * - Hidden マーカー(RESIDUAL 等)は Ch4・ショック前なので置かない(`docs/15` T3)。
 *
 * ゲーム内テキストにスロット符牒(M10 / M11 等)は出さない(`docs/15` 標準ルール)。M10 の検体は
 * 「先の解析で系統を特定した検体」と内容で指す。
 *
 * 出口 IP の扱い: W-01 の出口 45.77.12.30 は、M08 INCIDENT RESPONSE の封じ込め対応で監視
 * サーバーから遮断した C2 接続元と同じ値を再利用している(corpsec が自分で観測・遮断した IP。
 * Nadia の dropzone 案件のログとは別ルート。Infrastructure 回である本 unit で「出口はいくらでも
 * 使い捨てられる」の実例として回収する)。ただし submit のデコイには使わない(他ミッションの
 * 解答プール衝突を避ける。デコイは本ホストにしか出てこない新規 IP 3件)。
 */

const README = `corpsec ネットワークインテリジェンス — 受動観測アーカイブ

- passive DNS / netflow / TLS メタデータの集約結果を /srv/netint/ 配下に置いています。
- このフォルダ(loki/)は、先の解析で系統を特定した検体の C2 を継続観測したもの。
- 出口 IP はローテーションが激しいため、netflow だけでなく中継経路の
  再構成(relay-path.md)も併せて確認すること。読み取り専用。
`;

// On-path。M11 の submit（不変の中継点の特定）に必要な経路再構成の所見。
// 同じ本文中に Successor Infrastructure の観測マーカー `static-second-hop` がある。
const RELAY_PATH = `# 経路再構成の所見 — C2 "cdn-edge-metrics.example"

## 観測方法
- 検体の C2 宛てビーコンを、4つの観測窓(W-01〜W-04、各 3〜4 週間)で捕捉。
- 各窓について、netflow と TLS ハンドシェイクのタイミングから中継経路を再構成した。
- 出口(最終ホップ)の IP は beacon-endpoints.md にまとめてある。

## 結果
- 出口 IP は観測窓ごとにほぼ総入れ替え。ホスティング事業者も割当国も毎回違う。
  出口だけを潰しても、次の窓では別の出口に移っており本体には届かない。
- 一方、最後から2番目のホップは W-01〜W-04 のすべてで同一だった。
  - 同じ自己署名証明書を提示(Subject/Serial とも一致)。
  - TLS セッションチケットの発行実装も同一。
  - 応答の癖(初期ウィンドウサイズ、TCP オプションの並び)も一致。
- corpsec はこの不変の中継点を、追跡台帳で greyferry として管理している。

## 特記（経路の癖）
- この "最後から2番目が動かない" 構造は、2023 年以降に確認された複数回の
  経路再構成を跨いでも変わっていない。出口インフラを組み直しても、この一点
  だけは使い回している。corpsec はこの不変点を "static-second-hop" として
  台帳に登録し、経路が変わるたびに突き合わせている。
- 出口の総入れ替えは追跡を切るための動作だが、手前を固定してしまうと逆に
  そこが一貫した目印になる。
- 台帳名 greyferry は、この "static-second-hop" に対して付けた識別名。

## 提出
- 4つの観測窓すべてで不変だった中継点の台帳名を submit で報告すること
  （例: submit greyferry）。
`;

// 出口 IP の一覧(観測窓ごとに変わる)。W-02〜W-04 の3つが submit のデコイ
// (本ホストにしか出てこない新規 IP)。W-01 は dropzone 調査で見た接続元の再利用。
const BEACON_ENDPOINTS = `# ビーコン出口 IP(観測窓別)

W-01 (2026-01):  45.77.12.30      —  クラウド VPS(北米)。先の封じ込め対応で監視サーバーから遮断した C2 接続元と同一。
W-02 (2026-02):  91.219.28.14     —  ホスティング(東欧)。翌週には別 IP へ。
W-03 (2026-03):  103.26.128.55    —  クラウド VPS(アジア太平洋)。窓の途中でさらに 2 回変わった。
W-04 (2026-04):  146.70.99.18     —  商用 VPN の出口レンジ。

参考:
- 前年の観測では、よく知られた匿名化ネットワークの出口(185.220.101.47 等)も
  使われていた。出口は毎回この調子で使い捨てられる。
- 出口 IP を1つ止めても、数日以内に別の出口へ切り替わる。
- 意味があるのは「どの出口か」ではなく、その手前の変わらない部分。
`;

// 補助資料(Off-path)。マーカー `static-second-hop` は relay-path.md(On-path)側だけに
// 置き、こちらには入れない。
const HOSTKEYS = `# 最後から2番目のホップで観測した鍵・証明書(観測窓別)

W-01  cert Serial: 4b:1e:aa:07   hostkey SHA256: 9f2c...d1  ticket-impl: A
W-02  cert Serial: 4b:1e:aa:07   hostkey SHA256: 9f2c...d1  ticket-impl: A
W-03  cert Serial: 4b:1e:aa:07   hostkey SHA256: 9f2c...d1  ticket-impl: A
W-04  cert Serial: 4b:1e:aa:07   hostkey SHA256: 9f2c...d1  ticket-impl: A

出口側は毎回別物(Serial も鍵も全て相違)。ここに載せた手前のホップだけが4窓一致。
`;

export function createCorpsecNetintFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("srv", [
      dir("netint", [
        dir("loki", [
          file("README.txt", README),
          file("relay-path.md", RELAY_PATH),
          file("beacon-endpoints.md", BEACON_ENDPOINTS),
          file("hostkeys.txt", HOSTKEYS),
        ]),
      ]),
    ]),
    dir("home", [dir("analyst", [file("README.txt", "受動観測データは /srv/netint/loki/ に集約しています。\n")])]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nanalyst:x:1000:1000:analyst:/home/analyst:/bin/bash\n"),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
