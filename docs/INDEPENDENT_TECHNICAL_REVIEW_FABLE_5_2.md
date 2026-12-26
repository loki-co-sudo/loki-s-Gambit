# Loki's Gambit 独立技術レビュー（Fable 5.2）

> **この文書の位置づけ**: 独立レビュアーによる**改善提案**であり、確定した実装指示ではない。
> 採否・優先順位はオーナーが決める。採用する項目は「実装手順」を 1 項目 = 1 タスクとして切り出せる粒度で書いてある。
> 今回のレビューではコード・設定・テストを一切変更していない（追加したのは本書のみ）。
> ストーリー・キャラクター設定（`docs/01`〜`docs/16`）の内容面は評価対象外とし、技術面と学習ツールとしての設計だけを扱う。

## 1. レビュー概要

- レビュー日: 2026-11-10
- レビュアー: Claude Fable 5.2（独立技術レビュー。コード変更なし）
- 結論の要約:
  - 依存ライブラリなし（TypeScript + Vite のみ）で、仮想ファイルシステム・コマンド・ミッション・セーブを自前実装し、**423 件のテストが pass、型検査も通る**。ゲーム本編（全ルート）が実装済みで、完成度は高い。
  - 学習内容は「open port ≠ vulnerability」のように**判断の理由**を問う設計で、セキュリティ教材として筋が良い。
  - 課題は 3 点。(1) **学習効果を測る仕組みが無い**（正誤回数・ヒント利用・所要時間を記録していない）。(2) **セーブの版が変わると黙って全消去**される（開発中方針のまま）。(3) **ミッション固有の処理が `main.ts` に散在**し、ミッション追加時に本体の編集が必要。
  - CI が無い。テスト資産が大きいので、追加の効果が高い。

## 2. 対象ブランチ・コミット・確認範囲

| 項目 | 値 |
|---|---|
| リモート | `https://github.com/loki-co-sudo/loki-s-Gambit.git`（PRIVATE） |
| デフォルトブランチ | `master` |
| レビュー対象コミット | `6728b1a02b42ff04e92c39c383d492104e724843`（2026-09-08、`origin/master` の先頭） |
| ローカルとの差分 | ローカル `master` は 2 コミット先行（`CLAUDE.md` → `AGENTS.md` の名称変更と参照修正のみ、未 push）。実装コードに差は無い |

- 精読: `src/shell/interpreter.ts`、`src/shell/tokenizer.ts`、`src/fs/vfs.ts`（1〜120 行）、`src/state/saveManager.ts`、`src/missions/missionManager.ts`（`Mission` 型、`snapshotRunState` / `restoreRunState`）、`src/missions/chapter1.ts`（1〜90 行）
- 構造確認: `src/` 全体のファイル構成と行数、`src/main.ts` のセーブ呼び出し箇所とミッション ID 参照箇所、README のミッション一覧
- 実行した検証: `npx vitest run` → **30 ファイル / 423 テスト pass**、`npx tsc --noEmit` → エラーなし
- 実行していない検証: ブラウザでの実プレイ、スマートフォン実機での操作、`npm run build`、各ミッションの解答可能性の通しプレイ

## 3. プロジェクトの目的と現状

ブラウザで動く、セキュリティ学習用のシミュレーションゲーム。プレイヤーは駆け出しの診断士として、仮想ターミナルで
`ssh` / `ls` / `cat` / `nmap` / `hydra` 等を使い、依頼メールの調査課題を解いて `submit` で報告する。防御コンソール、
トレーニング（nmap / gobuster / hydra の 3 段階ドリル）、複数エンディングを持つ。

| 区分 | 内容 |
|---|---|
| 実装済み | ストーリー本編（M00〜FINAL、分岐ルート）、仮想 FS とホスト群、コマンド群、防御エンジン、トレーニング、セーブ/ロード（localStorage）、メタ進行、スマホ向けコマンドビルダー、BGM |
| 未実装 | 学習記録（試行回数・ヒント・時間）、セーブの版移行、CI、公開デプロイの定義（README に記載なし。未確認） |
| 残課題（リポジトリ内の記録） | `docs/fixメモ.md`（UI/UX の仕上げ項目。本レビューでは内容を精査していない） |

## 4. 技術的な強み（変更不要と判断した部分）

1. **実行時依存がゼロ**。`package.json` の依存は `typescript` / `vite` / `vitest` / `jsdom` のみ。サプライチェーンのリスクと保守負担が小さい。フレームワーク導入は提案しない。
2. **コマンドインタプリタが単純**（`runLine`: トークン化 → `Map` から検索 → 実行）。パイプ・リダイレクトを持たないのは、教材として扱うコマンド範囲に対して妥当。モードごとに別の `Map` を渡して使えるコマンドを絞れる設計も良い。**シェル文法の拡張は不要**。
3. **仮想 FS の直列化**（`Map` を配列に変換して保存、`toJSON` / `replaceState`）と、ホストごとのホームディレクトリ解決。過去の不具合（固定の `/home/user`）が理由付きで直されている。
4. **復元が副作用を出さない設計**（`restoreRunState` は完了リスナーを通らない直接代入）。ロード時に演出や報酬が再発火しない。
5. **`Mission` 型のコメントが設計意図を記録している**（各フィールドに導入日・理由・使ってよい場面）。下位モデルが既存の仕組みを誤用しにくい。
6. **ミッションのゲーティングがデータで表現されている**（`requiresMissionId` / `requiresAlsoMissionId`）ことと、連鎖を検査するテスト（`missionGraph.test.ts`、`missionChain.test.ts`）があること。
7. **学習設計**: デコイ解答ごとに「なぜ違うか」を返す（`incorrectMessage` / `incorrectChat`）。正解を教えずに判断基準へ誘導している。トレーニングの「判断のポイントカード」も同じ思想。

## 5. 重大な懸念事項

| ID | 重要度 | 要約 | 根拠の種類 |
|---|---|---|---|
| G1 | Medium | 学習効果を測るデータを記録していない | grep（該当実装なし） |
| G2 | Medium | セーブの版不一致で進行が黙って消える。移行の仕組みが無い | コード読解 |
| G3 | Medium | スマートフォンでの確実な保存契機が `beforeunload` のみ | コード読解 |
| G4 | Medium | ミッション固有の処理が `main.ts`（1749 行）に入っており、追加時に本体編集が必要 | コード読解 |
| G5 | Medium | CI が無い | 事実（`.github/` なし） |

High 以上は無い。データ損失（G2・G3）はプレイヤーの進行に限られ、外部への影響は無い。

## 6. 改善推奨事項

共通の完了条件: `npm test`（vitest）と `npm run build`（`tsc --noEmit` + vite build）が通る。挙動を変えたら同じコミットで `README.md` を更新する（`CLAUDE.md` の開発ルール）。**テストのアサーションを削除・弱体化しない。**

### G1（Medium）学習記録を保存し、振り返り画面で見せる

- **指摘内容**: ミッションごとの「誤答回数」「提出した誤答の内容」「開始から完了までの時間」「ヒント的な補助（コマンドビルダーの解答候補、チュートリアル）の利用」を記録していない。`src` 全体を `attempt|hintCount|wrongCount|elapsed|analytics` で検索し、該当する記録処理が無いことを確認した。
- **想定される影響**: (a) プレイヤーは自分がどこでつまずいたかを後から確認できない。(b) 作者は「どのミッションが難しすぎる／易しすぎるか」「どのデコイが効いているか」を判断する材料が無い。教材としての改善が勘に頼ることになる。
- **推奨する改善方針**: 端末内（localStorage）だけに保存する。外部送信はしない（プライバシーと運用コストの両面で不要）。
- **変更対象の候補**: 新規 `src/state/learningLog.ts` と `src/state/learningLog.test.ts`、`src/missions/missionManager.ts`（submit 判定箇所）、`src/state/saveManager.ts`、新規 UI（既存のメール／トレーニング画面と同じ作り方）
- **実装手順**:
  1. `learningLog.ts` に次を定義する。
     ```ts
     export interface MissionLearningRecord {
       missionId: string;
       firstAcceptedAt: string | null;   // ISO 文字列
       completedAt: string | null;
       wrongSubmissions: string[];        // 提出された誤答（最大 20 件、超過分は捨てる）
       wrongCount: number;                // 誤答の総数（上限なし）
       decoyHits: Record<string, number>; // デコイ別の回数
     }
     export class LearningLog {
       recordAccepted(missionId: string, now: Date): void;   // 初回だけ記録
       recordWrong(missionId: string, flag: string, isDecoy: boolean): void;
       recordCompleted(missionId: string, now: Date): void;  // 初回だけ記録
       get(missionId: string): MissionLearningRecord | undefined;
       toJSON(): MissionLearningRecord[];
       static fromJSON(data: unknown): LearningLog;          // 不正な形は空として扱う
     }
     ```
  2. `MissionManager` の submit 判定（`SubmitStatus` が `"incorrect"` / `"correct"` を返す箇所）と、受注処理（`accepted = true` にする箇所）から `LearningLog` を呼ぶ。`MissionManager` のコンストラクタに `LearningLog` を任意引数で渡し、未指定なら何もしない（既存テストを壊さないため）。`decoys` に含まれる誤答なら `isDecoy = true`。
  3. `restoreRunState` 経由（ロード）では記録しない（直接代入のため自然に呼ばれない。意図どおり）。
  4. 保存先はメタ進行と同じ扱いにする: 新しいキー `lokis-gambit:learning` に単独で保存する（本編セーブをリセットしても学習記録は残す。周回での変化を見るため）。`SaveManager` に `loadLearning()` / `saveLearning()` を `loadMeta` / `saveMeta` と同じ形で追加する。
  5. 表示: エンディング後、またはメニューから開ける「調査記録」画面を 1 枚追加する。ミッションごとに、所要時間（`completedAt - firstAcceptedAt`）、誤答回数、最も多く選んだデコイを表示する。**点数化・ランク付けはしない**（ゲームの文脈を壊さないため。数値をそのまま見せる）。
- **追加するテスト**（`learningLog.test.ts`）:
  - 誤答 3 回 → `wrongCount` が 3、`wrongSubmissions` に 3 件。
  - 誤答 25 回 → `wrongCount` が 25、`wrongSubmissions` は 20 件（**切り捨てが発動したことを件数で assert**）。
  - `recordAccepted` を 2 回呼んでも `firstAcceptedAt` は最初の値。
  - `fromJSON` に `null`、配列でない値、欠けたフィールドを渡しても例外にならない。
  - `MissionManager` 経由: デコイを submit → `decoyHits` が増える。正解を submit → `completedAt` が入る。
- **受入条件**: テスト pass。本編セーブを消しても学習記録が残る（手動確認）。README に「記録は端末内のみ」と明記。
- **追加検証の必要性**: 防御ミッション・`sudo` 完了型など submit を通らないミッションの記録方法（`recordCompleted` を `finalizeMission` から呼べば網羅できる見込みだが、呼び出し経路は未確認）。

### G2（Medium）セーブの版移行を用意し、黙って消さない

- **指摘内容**: `SaveManager.readBlob`（`src/state/saveManager.ts` 60〜70 行付近）は `blob.version !== SAVE_VERSION` なら `null` を返し、呼び出し元は新規開始する。ファイル冒頭のコメントに「壊れている / バージョン不一致なら黙って捨てて新規扱い（開発中の方針）」とある。`SAVE_VERSION` は `1` のまま。
- **追加の観察**: `load()` は 7 つのマネージャを順に復元し、途中で例外が出ると `false` を返すが、**それまでに復元済みの分は巻き戻らない**（例: `gameState` と `vfs` は復元済みで `missions` が失敗）。呼び出し元が新規開始の初期化で全マネージャを上書きするなら実害は無いが、未確認。
- **想定される影響**: 本編が完成し、今後は UI/UX の仕上げ期に入る。この段階でセーブ形式を変えると、遊んでいる人の進行（数時間分）が通知なしに消える。
- **実装手順**:
  1. `saveManager.ts` に `type Migration = (old: any) => any` と `const MIGRATIONS: Record<number, Migration> = {}`（キーは「移行元の版」）を追加する。現時点では空。
  2. `readBlob` を次の流れに変える: JSON を読む → `version` が数値でなければ `null` → `version > SAVE_VERSION` なら `null`（新しい版のセーブを古いコードで開いた） → `version < SAVE_VERSION` の間、`MIGRATIONS[version]` があれば適用して `version` を 1 つ進め、無ければ `null` → 最終的な blob を返す。
  3. `null` を返す前に、元の文字列を `lokis-gambit:save.bak` に退避する（1 世代のみ上書き）。破棄ではなく退避にすることで、後から移行関数を足して救済できる。
  4. `load()` が `false` になった理由を呼び出し元へ伝える: 戻り値を `"ok" | "none" | "incompatible" | "corrupt"` に変える（呼び出し箇所は `main.ts` の起動処理。`hasSave()` も同じ判定を使う）。`"incompatible"` / `"corrupt"` のときは、タイトル画面に「以前のセーブデータを読み込めませんでした（退避済み）」を 1 行表示する。
  5. `load()` の途中失敗対策: 復元前に各マネージャの現在状態を `snapshot` 系メソッドで取っておき、例外時に書き戻す。あるいは、全項目を先に検証（`GameState.fromJSON` 等を一時変数へ）してから代入する。後者の方が変更が小さい。
  6. `CLAUDE.md`（ローカルでは `AGENTS.md`）に規則を 1 つ追加する: 「`SaveBlob` の形を変えるときは `SAVE_VERSION` を上げ、`MIGRATIONS` に移行関数とテストを追加する」。
- **追加するテスト**（`saveManager.test.ts`）:
  - 版が 1 つ古い blob + 移行関数あり → 読み込める。移行関数が呼ばれたことを assert。
  - 版が古く移行関数なし → `"incompatible"`、かつ `lokis-gambit:save.bak` に元の文字列が入っている。
  - 版が新しい → `"incompatible"`。
  - 不正 JSON → `"corrupt"`、退避あり。
  - `missions` の復元で例外 → `gameState` が復元前の値のまま（途中失敗で半端な状態にならない）。
- **受入条件**: テスト pass。既存の `persistence.test.ts` / `saveManager.test.ts` が pass。
- **追加検証の必要性**: 現在の `SaveBlob`（版 1）に、過去のコミット間で互換性のない変更が既に入っていないか（`news` に `?? []` のフォールバックがあるため、少なくとも 1 回はフィールド追加が行われている）。

### G3（Medium）モバイルで確実に保存する

- **指摘内容**: 即時保存（`flush`）の契機は `window.addEventListener("beforeunload", …)`（`src/main.ts` 1671〜1672 行）だけ。その他は状態変化時の `scheduleSave()`（500ms デバウンス）。
- **想定される影響**: iOS Safari など、モバイルブラウザではタブを閉じる・アプリを切り替える・画面を消すときに `beforeunload` が発火しないことがある（ブラウザの一般的な挙動。実機での確認は未実施）。直前 500ms 以内の変化が失われる。通常は `scheduleSave` で保存されているため損失は小さいが、ミッション完了直後に画面を閉じる操作は起こりやすい。
- **実装手順**:
  1. `main.ts` の `beforeunload` 登録箇所に、`pagehide` と `visibilitychange`（`document.visibilityState === "hidden"` のとき）でも `saveManager.flush()` を呼ぶ処理を足す。3 つとも `if (gameStarted)` の条件を付ける。
  2. 登録処理を `src/state/saveTriggers.ts` の `installSaveTriggers(win, doc, flush, isStarted)` に切り出す（`main.ts` に直接書くとテストできないため）。
- **追加するテスト**（jsdom）: `visibilitychange` を `hidden` で発火 → `flush` が 1 回呼ばれる。`visible` では呼ばれない。`isStarted()` が `false` なら呼ばれない。`pagehide` でも呼ばれる。
- **受入条件**: テスト pass。
- **追加検証の必要性**: 実機（iOS Safari、Android Chrome）で、ミッション完了直後にアプリを切り替えて戻り、完了状態が残っていること。

### G4（Medium）ミッション固有の処理を `main.ts` から定義側へ移す

- **指摘内容**: `main.ts` にミッション ID を直接参照する分岐がある（確認できたもの: 1026 行 `m02-open-port`、1345 行 `final-showdown`、1371 行 `k04-the-gambit`、1433 行 `onboarding`）。`chapter1.ts` 冒頭のコメントも「M02 完了時に main.ts が書き出す」と述べている。`Mission` 型には既に `onMailOpen`、`insightOnComplete`、`skipCompletionFx`、`submit.onCorrect` などのフックがあるが、「完了時に仮想 FS へファイルを書く」「完了直後に専用演出を起動する」は型で表現できず、`main.ts` に書かれている。
- **想定される影響**: 新しいミッションで同種の処理が必要になるたびに `main.ts`（1749 行）を編集する。下位モデルのエージェントにとって、変更箇所の特定と副作用の把握が難しい最大のファイルである。
- **推奨する改善方針**: 全面的な分割はしない（動いている 1749 行を一度に組み替えるリスクが大きい）。**今ある 4 箇所の分岐を、`Mission` 型のフックに置き換える**ことだけを行う。
- **実装手順**（1 分岐ずつ、別コミットで）:
  1. `Mission` に `onComplete?: (ctx: MissionCompleteContext) => void` を追加する。`MissionCompleteContext` は必要最小限にする: `{ vfsFor(host: string): VirtualFileSystem; gameState: GameState }`（M02 の「所見メモを書き出す」に必要な範囲）。`shell/context.ts` を import しない（循環参照を避ける。`submit.onCorrect` のコメントにある制約と同じ）。
  2. M02 の処理（`main.ts` 1026 行付近）を `chapter1.ts` の `M02_OPEN_PORT.onComplete` へ移し、`main.ts` 側は「完了リスナーで `mission.onComplete?.(ctx)` を呼ぶ」1 行にする。
  3. `final-showdown` / `k04-the-gambit` の専用演出は、`Mission` に `completionFx?: "ending" | "shock"` のような列挙を追加し、`main.ts` は ID ではなくこの値で分岐する。
  4. `onboarding` のチュートリアル提示は、既存の `tutorialOffered` と同じ場所に `offersTutorial?: boolean` を足して ID 比較をやめる。
  5. 4 つとも移したら、`main.ts` を `mission.id ===` で検索して 0 件であることを確認する。
- **追加するテスト**: M02 完了で所見メモのファイルが仮想 FS に存在する（既存テストがあれば流用。無ければ `mission.test.ts` に追加）。`completionFx` を持つミッションが 2 件であること、`offersTutorial` が 1 件であることを `missionGraph.test.ts` で固定する。
- **受入条件**: `grep -n 'mission\.id ===' src/main.ts` が 0 件。423 件 + 追加分が pass。
- **追加検証の必要性**: 演出の見た目は自動テストで確認できないため、K04 と FINAL の完了を手動で 1 回ずつ通す。
- **やらないこと**: `Mission` の定義（データ）と実行時状態（`accepted` / `completed` 等）の分離。理想的には分けるべきだが、`snapshotRunState` / `restoreRunState` が既に境界として機能しており、現状で不整合は起きていない。**このままでよい**。

### G5（Medium）CI を追加する

- **実装手順**: `.github/workflows/ci.yml` を追加。`on: pull_request` と `push`（`master`）、`ubuntu-latest`、Node 20、`npm ci` → `npm test` → `npm run build`。
- **受入条件**: PR で緑になる。
- **追加検証の必要性**: Actions の利用枠（他リポジトリで節約運用をしているため、`pull_request` のみにする選択肢もある。オーナー判断）。

### G6（Low）仮想 FS のパス解決で `..` がルートを越える場合

- **根拠**: `normalizeSegments`（`src/fs/vfs.ts`）は `..` で `base.pop()` する。空配列への `pop()` は何もしないため、`cd ../../../..` はルートに留まる。実機のシェルと同じ挙動であり、**問題なし**。記録のみ。

### G7（Low）トークナイザのエスケープ

- **根拠**: `tokenize` は引用符（`"` / `'`）を扱うが、バックスラッシュのエスケープと、閉じていない引用符のエラーを扱わない（閉じ忘れは行末まで 1 トークンになる）。
- **判断**: 教材で扱うコマンドの範囲では不足が無い。閉じ忘れを実機風に `>` の継続プロンプトにする必要はない。**このままでよい**。初学者がつまずく場合に限り、「引用符が閉じていません」のヒントを 1 行出す対応を検討する。

### G8（Low）学習内容の正確性を保つ仕組み

- **指摘内容**: ゲーム内のコマンド出力（`nmap`、`netstat`、設定ファイル）は手書きのテキストである。実ツールの出力形式と食い違っても検出する仕組みは無い。
- **判断**: 完全な再現は目的ではない。ただし「学習者が実機で同じコマンドを打ったときに混乱しない」ことは重要。**新しいコマンド出力を追加するときは、実機の出力を 1 回取得して見比べた旨を PR に書く**、という運用規則を `CLAUDE.md` に 1 行足すことを推奨する（文書のみ）。既存の出力の正確性は本レビューでは検証していない。

## 7. 優先順位付きの改善ロードマップ

| 順 | 項目 | 規模 | 備考 |
|---|---|---|---|
| 1 | G5 CI | 小 | 以降の変更の安全網。最初に入れる |
| 2 | G3 モバイル保存 | 小 | 独立した小変更 |
| 3 | G2 セーブ移行 | 中 | 公開・配布の前に必須。形式を変える変更（G1）より先に行う |
| 4 | G1 学習記録 | 中 | 教材としての価値を上げる中心項目。本編セーブとは別キーなので G2 と競合しない |
| 5 | G4 `main.ts` の分岐整理 | 中（4 コミット） | 新規ミッションを追加する予定が出た時点で行えばよい |

## 8. 推奨するテスト・検証方法

- **通しプレイの自動化**（未実装の検証として最も効果が高い）: 各ミッションについて「受注 → 想定コマンド列 → `submit` 正解 → 完了報告送信」をコマンド列として記述し、`runLine` で順に流して完了状態になることを確認するテストを、本編スパイン（README 58 行のミッション連鎖）に沿って 1 本書く。既存の `mission.test.ts`（2048 行）が個別に行っていることを、連鎖として繋げる。ミッション追加時に「解けなくなった」ことを検出できる。
- **セーブ互換テスト**: 現在の版のセーブ blob を `src/state/__fixtures__/save-v1.json` として 1 つ保存し、「このファイルを読み込める」テストを追加する。形式を変えたのに `SAVE_VERSION` を上げ忘れた場合に失敗する。
- **モバイル操作**: 幅 320〜390px でのコマンドビルダー操作は、既存の `terminal.mobileInput.test.ts`、`commandBuilder.test.ts` がある。実機確認はリリース前に 1 回。

## 9. 未確認・未検証の事項

- ブラウザでの実プレイ、スマートフォン実機での操作感、BGM、演出。
- 各ミッションの難易度曲線と、プレイヤーの理解度に応じた難易度調整の妥当性（コード上、難易度の動的調整は実装されていない。トレーニングの 3 段階ロックは実装済み）。
- ゲーム内のコマンド出力・設定ファイルの技術的正確性（G8）。
- `docs/fixメモ.md` の残課題の内容。
- `src/main.ts` の全体（セーブ呼び出しと ID 分岐の箇所のみ確認）、`src/defense/engine.ts`、`src/ui/` 配下。
- 公開方法（ホスティング先、PWA 化の有無）。
- `innerHTML` の使用が `src` に 2 件ある（内容は未確認。ゲーム内の固定文字列であれば問題ない。プレイヤー名など入力値を含む場合は `textContent` へ変更する）。

## 10. 総合評価

| 観点 | 評価 | 根拠 |
|---|---|---|
| ゲームシステムの拡張性 | 良 | ミッションはデータ定義、ゲーティングもデータ。固有処理の一部が本体にある（G4） |
| 仮想 FS・インタプリタ | 良 | 単純で目的に合っている。拡張不要 |
| 状態管理・セーブ | 可 | 復元の副作用対策は良い。版移行なし（G2）、モバイルの保存契機（G3） |
| 学習内容 | 良 | 判断理由を問う設計、デコイごとのフィードバック |
| 教育効果の測定 | 未実装 | G1 |
| スマートフォン操作 | 良（コード上） | コマンドビルダーとテストあり。実機は未確認 |
| ミッション追加の開発効率 | 可 | 型コメントが充実。`main.ts` 編集が必要な場合がある |
| テスト | 良 | 423 件。CI なし（G5） |

ゲームとしては完成に近く、技術的な大きな作り直しは不要である。**学習ツールとしての価値を上げる最短の手は G1（学習記録）**で、
公開前に必要な土台は G2・G3・G5 である。
