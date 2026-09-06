import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * K03 OLD HABITS 用のホスト met-timeline (10.0.3.11)。ロンドン警視庁サイバー犯罪捜査班が
 * 外部協力者向けに用意した、時系列相関の作業用の読み取り専用共有(met-case-share の別系統。
 * Owen の強みが timeline 分析なので `docs/14` 4.3 に合わせた作業場)。
 *
 * `/srv/timeline/loki/` に、単一の行為者(捜査内部の呼称「LOKI」)と見て照合中の侵入事件から
 * 抽出したセッション開始時刻と、その事案で使われた中継チェーンが passive DNS に初出した時刻を
 * 置く。教材上の点 (`docs/03` Ch4 K03 / `docs/05` Timing / Routing Pattern):
 * - セッション開始時刻を壁時計(UTC)で見ると、事案ごとにバラバラに見える(出口の地理が
 *   毎回違うため)。
 * - しかし「その中継チェーンが初めて観測された時刻」を 0 として経過時間で正規化すると、
 *   4事案すべてで最初の接触が +71h、以降は約 24h ごとの 40 分幅に収まる = ツールが生む
 *   固定スケジュール。中継を組み替えても、この位相は暦ではなく provisioning に固定されている。
 * - Met はこの相関を "phase-locked" として記録し、パターン全体を追跡符牒 nightjar と呼ぶ。
 * - 提出解答は nightjar。デコイは Met が検討して棄却したパターン仮説(kingfisher / redwing)と、
 *   壁時計の時刻そのもの(0314)。
 *
 * Successor 必須Trace の Timing / Routing Pattern 観測点(`src/state/successorTrace.ts`、
 * `docs/15` T3。unit 7(Fingerprint)/ unit 9(Infrastructure)と同じ「観測 → `trace` で記録」):
 * - `alignment.md`(On-path。submit のために必ず読む)の「特記」節に、この位相固定が2023年
 *   以降の複数回の中継組み替えを跨いでも変わっていない、と書いてあり、Met がそれを
 *   `phase-locked` として符牒化している。`cat` で表示すると Insight が出る(観測)が、
 *   `trace phase-locked` を打つまで `successorTrace.timingPattern` は立たない(記録)。
 *
 * 意図的に外していること(`docs/14` 4.5 / 09 #12):
 * - Human Loki の顔・本名・生い立ちは書かない。各事案の「被疑者」欄は「特定に至らず」で固定。
 * - malware 文字列・relay の識別名(`greyferry` 等)は書かない(それは M10 / M11 の題材)。
 *   ここが扱うのは時刻の相関だけ。
 */

const README = `外部協力者向け 読み取り専用共有 — ロンドン警視庁 時系列相関ワークスペース

- /srv/timeline/loki/ に、単一の行為者(内部呼称「LOKI」)と見て照合中の
  侵入事件から抽出したセッション開始時刻(sessions.csv)と、その事案で
  使われた中継チェーンの passive DNS 初出時刻(relay-firstseen.md)を置いています。
- 依頼内容は、中継の組み替えを跨いで崩れない時刻の相関が1つあるかどうかの確認です。
- alignment.md に当方の作業メモと結論をまとめています。
- 本共有内の情報を外部へ転載しないこと。
`;

// 各事案のセッション開始時刻(UTC)。壁時計で見るとバラバラ(22時台 / 4時台 / 15時台 / 8時台)。
// 各事案とも「その中継チェーン初出 + 71h」で1回目、以降は約 24h 間隔で、幅 40 分以内のバンド。
const SESSIONS = `# セッション開始時刻(UTC) — 事案別

事案 A (2023 冬):
  2023-01-14 22:07
  2023-01-15 22:19
  2023-01-16 21:58
  2023-01-17 22:11

事案 B (2024 初夏):
  2024-06-03 04:19
  2024-06-04 04:31
  2024-06-05 04:08
  2024-06-06 04:22

事案 C (2025 春):
  2025-03-09 15:33
  2025-03-10 15:12
  2025-03-11 15:49
  2025-03-12 15:20

事案 D (2025 秋):
  2025-10-21 08:48
  2025-10-22 08:25
  2025-10-23 09:05
  2025-10-24 08:39

注: 出口ノードの割当国が事案ごとに違うため、現地時間に直しても揃わない。
`;

// 各事案で使われた中継チェーンが passive DNS に初めて現れた時刻。
// いずれも「1回目のセッション開始のちょうど 71h 前」に一致する。
const RELAY_FIRSTSEEN = `# 中継チェーンの passive DNS 初出時刻(UTC)

事案 A: 2023-01-11 23:07  (+71h で 01-14 22:07 の最初のセッション)
事案 B: 2024-05-31 05:19  (+71h で 06-03 04:19)
事案 C: 2025-03-06 16:33  (+71h で 03-09 15:33)
事案 D: 2025-10-18 09:48  (+71h で 10-21 08:48)

各事案の中継チェーンは互いに無関係(共有ノードなし、別事業者、別国)。
組み替えのたびに新規に立てられている。
`;

// On-path。K03 の submit（崩れないパターンの特定）に必要な作業メモと結論。
// 同じ本文中に Successor Timing Pattern の観測マーカー `phase-locked` がある。
const ALIGNMENT = `# 時系列相関の作業メモ — 「LOKI」照合

## やったこと
- sessions.csv の各セッション開始時刻から、relay-firstseen.md の「その事案の
  中継チェーン初出時刻」を引き、経過時間(h)へ正規化した。

## 結果(正規化後)
- 事案 A / B / C / D のいずれも:
  - 最初のセッション: 中継初出からちょうど +71h。
  - 2回目以降: 約 24h 間隔で 3 回、いずれも幅 40 分以内のバンドに収まる。
- 壁時計では 22時台 / 4時台 / 15時台 / 8時台とバラバラだったが、
  正規化するとすべて同じスケジュール(+71h → +95h → +119h → +143h)に重なる。
- このスケジュールは暦(曜日・時刻)ではなく、中継チェーンを立てた時刻に
  位相が固定されている。ツールが provisioning を起点に動いていると見られる。
- Met はこの相関を "phase-locked" として記録している。
- パターン全体の追跡符牒は nightjar。

## 棄却した仮説
- kingfisher: 活動が UTC 03〜04 時台に集中する、という仮説。事案 A / C / D では
  成り立たず(出口の地理でずれる)。棄却。
- redwing: 事案間の間隔(前の事案の終了から次の開始まで)が一定、という仮説。
  A→B と C→D では近いが B→C で崩れる。偶然と判断。棄却。

## 特記（癖）
- この "中継を立ててから +71h で最初の接触、以降固定スケジュール" という位相の
  固定は、2023 年以降に確認された複数回の中継組み替えを跨いでも変わっていない。
  インフラを毎回新品にしても、この時間の測り方だけは使い回している。Met は
  この不変の位相を "phase-locked" として符牒に登録し、事案が増えるたびに
  突き合わせている。
- 出口をいくら替えても、"いつ動くか" の測り方が同じなら、そこが目印になる。

## 提出
- 中継の組み替えを跨いで崩れなかったパターンの追跡符牒を submit で報告すること
  （例: submit nightjar）。
`;

export function createMetTimelineFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("srv", [
      dir("timeline", [
        dir("loki", [
          file("README.txt", README),
          file("alignment.md", ALIGNMENT),
          file("sessions.csv", SESSIONS),
          file("relay-firstseen.md", RELAY_FIRSTSEEN),
        ]),
      ]),
    ]),
    dir("home", [dir("guest", [file("README.txt", README)])]),
    dir("etc", [
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nguest:x:1000:1000:guest:/home/guest:/bin/bash\n"),
    ]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
