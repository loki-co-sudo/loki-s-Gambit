import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * C04 TEMPORARY ALLIANCE 用のホスト met-jointreview (10.0.3.13)。Owen Shaw と主人公の
 * 合同レビュー用ワークスペース(「限定協力」を場として具体化したもの)。
 *
 * 教材上の点 (`docs/03` Ch7 C04 = Owen との限定協力、FINAL 直前の最後の Owen ビート):
 * - Owen は作戦(final-showdown = AEGIS 防衛)開始までに、Loki の身元に関する未決の
 *   リードを1本だけ本気で追いたい。判断軸は「裏付けの強さ」ではなく
 *   「作戦開始までの時間で結果が出るか」。
 * - `LEAD-RELAY` (解答) = 以前の調査で特定した不変の中継点(M11 の greyferry /
 *   static-second-hop に相当。ここでは台帳名を literal で書かない — 他ミッションの
 *   解答トークン混入を避けるため、かつ Owen の triage ノートは「特定済みの中継点」で足りる)。
 *   現用、合法傍受の手続きが係属中で、作戦中に攻撃がこの経路を通れば実データが取れる。
 * - デコイ(いずれも期間内に結果が出ない):
 *   - `LEAD-HANDLE` = ハンドルの改称履歴(K02 の l0k1 → l0ki_ghost に相当。literal は書かない)。
 *     前段のログイン元がすべて非協力の防弾ホスティングで令状が通らない。追跡は行き止まり。
 *   - `LEAD-BROKER` = Shadow Net の情報仲介者 Nadia Clarke。活動タイミングの重なり、
 *     Loki が動いた夜だけ遅い応答、知り得ないはずの細部、似た言い回し(`docs/14` 5.16)。
 *     **ただし状況証拠のみ**。IP 一致なし / 同時ログインの記録なし / 本人確認に至る物証なし。
 *     本人に当てても核心は話さない(過去の照会でも「長いから」)。開示手続きに乗らない。
 *     → 疑惑は最大化するが、プレイヤー自身が「期間内には動けない」と判断して脇へ置く。
 *        `docs/03` Ch7「Nadia 疑惑は最大化するが否定しない」/「Normal では未解決」。
 *        Nadia = Loki を証明する物証も、Nadia ≠ Loki の alibi も置かない(`docs/14` 5.16)。
 *   - `LEAD-MARKET` = Loki 帰属データを転売した市場ペルソナ。照合の結果、出所ではなく
 *     無関係の転売者と判明。今回の身元とは無関係。
 * - Ch7 なので「Loki は存在感を薄める」(Ch6)の制約からは出る。VFS で Loki への言及・
 *   Nadia への疑いを書いてよい。ただし時間跳躍・ショック・P960・スロット符牒 (C04 等) は
 *   引き続きプレイヤー可視面に出さない。
 * - Successor 必須 Trace / Hidden の観測点は置かない。報酬なし(Owen は買収されない `docs/14` 4.9)。
 */

const HOME_README = `met-jointreview — Owen Shaw との合同レビュー用(読み取り専用)

- 未決リードは /srv/review/ (README.txt に一覧)
- guest アカウント。読み取りのみ。
`;

const DIR_README = `# /srv/review/

Loki の身元に関する未決のリード。作戦開始まで時間が無い。1本だけ本気で追う。
- LEAD-RELAY.md
- LEAD-HANDLE.md
- LEAD-BROKER.md
- LEAD-MARKET.md

判断軸は「裏付けの強さ」ではなく「作戦開始までの時間で結果が出るか」。
`;

const LEAD_RELAY = `# LEAD-RELAY — 未決リード

## 内容
以前の調査で特定した、出口を組み替えても不変の中継点。現時点でも現用。

## 裏付け
passive DNS と netflow の継続観測。組み替えを跨いで同一の中継点が残り続けている。

## 追跡可能性
高い。運用元は協力可能な事業者。合法的な傍受手続きが係属中で、まもなく通る見込み。

## 作戦開始までに結果が出るか
出る。作戦中に攻撃がこの経路を通れば、その場で実トラフィックを取得できる。
`;

const LEAD_HANDLE = `# LEAD-HANDLE — 未決リード

## 内容
初期のハンドルから現行のハンドルへの改称履歴。同一人物であることはほぼ確実。

## 裏付け
フォーラム投稿の文体、PGP 鍵の再利用、活動空白期の一致。

## 追跡可能性
低い。改称の各段でログイン元をたどると、いずれも非協力の防弾ホスティングに突き当たる。
当該国では令状が通らず、事業者も応じない。

## 作戦開始までに結果が出るか
出ない。行き止まりが分かっているだけで、そこから先へ進めない。
`;

const LEAD_BROKER = `# LEAD-BROKER — 未決リード

## 内容
Shadow Net の情報仲介者 Nadia Clarke。長く追ってきた相手。
- 活動のタイミングが Loki の動きと重なる。
- Loki が動いた夜だけ、応答が遅い。
- 知り得ないはずの細部を知っていることがある。
- 言い回しが Loki に似る場面がある。

## 裏付け
状況証拠のみ。IP の一致なし。同時ログインの記録なし。本人確認に至る物証なし。
Nadia Clarke は実在の一人の人物で、学歴・職歴・納税の履歴もたどれる。

## 追跡可能性
低い。本人に当てても核心は話さない。過去の照会でも、なぜ分かるのかは
「長いから」としか答えていない。何が長いのかは言わない。

## 作戦開始までに結果が出るか
出ない。開示手続きに乗せられる物証が無い。疑いは残るが、動けない。
`;

const LEAD_MARKET = `# LEAD-MARKET — 未決リード

## 内容
Loki 帰属とされたデータを転売した市場ペルソナ。

## 裏付け
出品履歴、決済の痕跡。

## 追跡可能性
中程度。ペルソナ自体は追える。

## 作戦開始までに結果が出るか
出ない。照合の結果、データの出所ではなく無関係の転売者と判明。今回の身元とは無関係。
`;

export function createMetJointReviewFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("srv", [
      dir("review", [
        file("README.txt", DIR_README),
        file("LEAD-RELAY.md", LEAD_RELAY),
        file("LEAD-HANDLE.md", LEAD_HANDLE),
        file("LEAD-BROKER.md", LEAD_BROKER),
        file("LEAD-MARKET.md", LEAD_MARKET),
      ]),
    ]),
    dir("etc", [
      file(
        "passwd",
        "root:x:0:0:root:/root:/bin/bash\nguest:x:1000:1000:guest:/home/guest:/bin/bash\n",
      ),
    ]),
    dir("home", [dir("guest", [file("README.txt", HOME_README)])]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
