# fixメモ

READMEの記述と実装を突き合わせて見つかった「想定とのズレ」と、リファクタリング候補を残しておく生きたメモ。
各項目は独立して着手できる。優先度は目安。着手・完了したらチェックを付けていく。

調査日: 2026-07-18 / 対象コミット: 405fbde

---

## A. 実装とドキュメント/コメントのズレ

### A-1. nmapのポート発見順が「ばらつく」と書いてあるが、実際は昇順固定 〔優先度: 中〕

- 該当: `src/commands/network.ts:62-66`、README L99
- README/コメントは「発見順は昇順固定ではなく多少ばらつく方が自然」と述べているが、
  実装は `for (const p of host.ports)` で**配列の定義順(=ポート番号の昇順)そのまま**に
  `Discovered open port` を出している。ランダムにしているのは各行の**表示間隔(sleep)だけ**で、
  順序はばらついていない。
- 対応案(どちらか):
  - (a) 発見フェーズ用に `host.ports` のコピーをシャッフルしてから回す(結果テーブル側は昇順のまま)。
  - (b) 実装を正としてコメント/READMEの「順序がばらつく」記述を削る。
- 補足: 判定に使うのは結果テーブルの数値なので、どちらでもゲーム進行への影響はない。

### A-2. 訓練コンソールのパーツ選択に、ストーリーのホストIPが漏れている 〔優先度: 中〕

- 該当: `src/commands/network.ts:25`(nmap)、`src/commands/attack.ts:163`(hydra) の
  `getChoices: () => KNOWN_HOST_IPS...`
- `hosts.ts:47-52` は「練習用ホストのIPをストーリー側の候補に見せない(ネタバレ防止)」ことを
  重視しているが、**逆方向**が抜けている。TRAININGコンソールで nmap / hydra をパーツ選択すると、
  候補チップにストーリーの `10.0.2.15`(target-server)・`10.0.2.50`(oliver-test)が並んでしまう。
  練習環境からストーリーのターゲットが覗ける状態で、分離設計の意図と逆。
- 対応案: `getChoices(ctx)` が `ctx.training` の有無を見て候補を出し分ける(訓練中は空、または
  ドリル対象IPのみ)。`CommandPartSlot.getChoices` は既に `ctx` を受け取れるので実装可能。

### A-3. submitの不正解対象選択コメントが不正確 〔優先度: 低〕

- 該当: `src/missions/missionManager.ts:247`
- コメントは「先頭(=受注が古い方)を採用」とあるが、`candidates[0]` は `missions` 配列の
  **定義順**で最初の accepted かつ未完了のミッションであり、accept した時刻順ではない。
  現状は定義順とプレイ順がほぼ一致するため実害はないが、将来ミッションが増えると誤解の元。
- 対応案: コメントを「定義順で先のミッション」に修正するか、本当に受注順にしたいなら
  `accepted` になった順を保持する(タイムスタンプ or 受注順カウンタ)。

---

## B. リファクタリング候補

### B-1. wordlist(rockyou-mini)の内容が2箇所に重複 〔優先度: 中〕

- 該当: `src/fs/world.ts:60-62` と `src/fs/trainingRange.ts:4`
- 同じ6件の配列 `["123456","password","letmein","qwerty123","Summer2024!","dragon2024"]` が
  両方にベタ書きされている(trainingRange側のコメントにも「world.tsにある辞書と同内容」と明記)。
  片方だけ編集するとストーリーと訓練でズレる。
- 対応案: 共通の定数(例 `src/fs/wordlists.ts` に `ROCKYOU_MINI`)へ切り出して両者が参照する。

### B-2. 3つのコンソールUIでコードが大量に重複 〔優先度: 中(規模大)〕

- 該当: `src/ui/terminal.ts` / `src/ui/trainingConsole.ts` / `src/ui/defenseConsole.ts`
- `print` / `printError` / `clearScreen` / `applyMode` / `reflectDraft` / モード切替配線 /
  モバイル実行・削除ボタン配線 / autoGrow・CommandBuilder のセットアップが、3クラスでほぼ同一。
  特に Terminal と TrainingConsole は `dispatch`(slowPrint判定→runLine→再フォーカス)まで瓜二つ。
- 対応案: 共通の基底クラス(または委譲するヘルパ)に「画面出力・入力欄・モード切替」を寄せ、
  各コンソールは固有部分(コマンドセット、開始時のバナー、完了演出)だけ持つ形にする。
  規模が大きいので、挙動を変えずに1クラスずつ移す方針が安全。

### B-3. `sleep` ヘルパが4ファイルで個別定義 〔優先度: 低〕

- 該当: `src/commands/attack.ts:5` / `src/commands/misc.ts:4` / `src/commands/network.ts:4` /
  `src/main.ts:327`
- まったく同じ `sleep(ms)` が4回定義されている。共通ユーティリティ(例 `src/util/sleep.ts`)へ。

### B-4. `main.ts` の `buildLayout` 戻り値が60行超のインライン型 〔優先度: 低〕

- 該当: `src/main.ts:51-112`
- 巨大なインラインのオブジェクト型リテラルで可読性が低い。named interface に切り出すと、
  `main()` 冒頭の分割代入との対応も追いやすくなる。

### B-5. gobuster訓練のwordlist指定がパスワード辞書 〔優先度: 低(リアルさnit)〕

- 該当: `src/missions/trainingManager.ts`(gobusterドリルの `syntax`)
- `gobuster dir ... -w /usr/share/wordlists/rockyou-mini.txt` を提示しているが、rockyou系は
  パスワード辞書で、ディレクトリ探索には dirb/dirbuster 系の辞書を使うのが実機の常道。
  gobuster実装は `HostDef.webPaths` を使い、VFSのwordlistは読まないため機能上の問題はないが、
  「なるべくリアルに」の方針からするとチグハグ。
- 対応案: 訓練VFSにディレクトリ探索用の辞書(例 `common.txt`)を用意し、syntaxもそちらを指すよう変更。

---

## C. 明示依頼で対応する項目

### C-1. タイトル画面BGMがページ表示直後に鳴らない 〔対応済み: 405fbde の次コミット〕

- 該当: `src/main.ts` `setupTitleScreen`
- 現状はタイトルmp3を**ミュートで自動再生**し、最初のユーザー操作(pointerdown/keydown)で
  ミュート解除する実装。そのため最初の操作がENTERタップだと、結局ENTERまで無音になる。
- 方針: ページ表示直後にまず**音ありでの自動再生**を試み、ブラウザに拒否された場合だけ
  従来のミュート自動再生+初回操作で解除にフォールバックする。
  (ブラウザの自動再生ポリシー上、ユーザー操作前の音出しが保証されない環境は残るが、
  許可される環境では即座に鳴るようになり、拒否環境でも従来と同等の挙動を保つ。)
