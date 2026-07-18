# fixメモ

READMEの記述と実装を突き合わせて見つかった「想定とのズレ」と、リファクタリング候補を残しておく生きたメモ。
各項目は独立して着手できる。優先度は目安。着手・完了したらチェックを付けていく。

調査日: 2026-07-18 / 対象コミット: 405fbde

---

## A. 実装とドキュメント/コメントのズレ

### A-1. nmapのポート発見順が「ばらつく」と書いてあるが、実際は昇順固定 〔優先度: 中〕〔対応済み〕

- 該当: `src/commands/network.ts:62-66`、README L99
- README/コメントは「発見順は昇順固定ではなく多少ばらつく方が自然」と述べているが、
  実装は `for (const p of host.ports)` で**配列の定義順(=ポート番号の昇順)そのまま**に
  `Discovered open port` を出している。ランダムにしているのは各行の**表示間隔(sleep)だけ**で、
  順序はばらついていない。
- 対応案(どちらか):
  - (a) 発見フェーズ用に `host.ports` のコピーをシャッフルしてから回す(結果テーブル側は昇順のまま)。
  - (b) 実装を正としてコメント/READMEの「順序がばらつく」記述を削る。
- 補足: 判定に使うのは結果テーブルの数値なので、どちらでもゲーム進行への影響はない。
- 対応: (a)を採用。`[...host.ports].sort(() => Math.random() - 0.5)`したコピーを発見フェーズの
  表示にのみ使い、結果テーブルは`host.ports`の定義順(昇順)のまま。実機で確認済み(発見順と
  結果テーブルの順序が一致しないことをスクリーンショットで確認)。

### A-2. 訓練コンソールのパーツ選択に、ストーリーのホストIPが漏れている 〔優先度: 中〕〔対応済み〕

- 該当: `src/commands/network.ts:25`(nmap)、`src/commands/attack.ts:163`(hydra) の
  `getChoices: () => KNOWN_HOST_IPS...`
- `hosts.ts:47-52` は「練習用ホストのIPをストーリー側の候補に見せない(ネタバレ防止)」ことを
  重視しているが、**逆方向**が抜けている。TRAININGコンソールで nmap / hydra をパーツ選択すると、
  候補チップにストーリーの `10.0.2.15`(target-server)・`10.0.2.50`(oliver-test)が並んでしまう。
  練習環境からストーリーのターゲットが覗ける状態で、分離設計の意図と逆。
- 対応案: `getChoices(ctx)` が `ctx.training` の有無を見て候補を出し分ける(訓練中は空、または
  ドリル対象IPのみ)。`CommandPartSlot.getChoices` は既に `ctx` を受け取れるので実装可能。
- 対応: `src/commands/trainingChoices.ts`に`trainingChoices(ctx, tool)`を追加し、
  `ctx.training`かつ`drill.tool`が一致する場合のみ`drill.syntax`からツール名を除いた
  引数部分を1件返す(不一致・非訓練時は空/ストーリー側候補)。nmap/hydra双方に適用し、
  実機でnmap No.1のパーツ選択チップが`10.50.0.11`のみ(ストーリーの`10.0.2.15`/`10.0.2.50`は
  出ない)であることを確認済み。

### A-3. submitの不正解対象選択コメントが不正確 〔優先度: 低〕〔対応済み〕

- 該当: `src/missions/missionManager.ts:247`
- コメントは「先頭(=受注が古い方)を採用」とあるが、`candidates[0]` は `missions` 配列の
  **定義順**で最初の accepted かつ未完了のミッションであり、accept した時刻順ではない。
  現状は定義順とプレイ順がほぼ一致するため実害はないが、将来ミッションが増えると誤解の元。
- 対応案: コメントを「定義順で先のミッション」に修正するか、本当に受注順にしたいなら
  `accepted` になった順を保持する(タイムスタンプ or 受注順カウンタ)。
- 対応: コメントを「定義順で先に来る方(受注した順とは限らない)」に修正。挙動は変更なし。

---

## B. リファクタリング候補

### B-1. wordlist(rockyou-mini)の内容が2箇所に重複 〔優先度: 中〕〔対応済み〕

- 該当: `src/fs/world.ts:60-62` と `src/fs/trainingRange.ts:4`
- 同じ6件の配列 `["123456","password","letmein","qwerty123","Summer2024!","dragon2024"]` が
  両方にベタ書きされている(trainingRange側のコメントにも「world.tsにある辞書と同内容」と明記)。
  片方だけ編集するとストーリーと訓練でズレる。
- 対応案: 共通の定数(例 `src/fs/wordlists.ts` に `ROCKYOU_MINI`)へ切り出して両者が参照する。
- 対応: `src/fs/wordlists.ts`に`ROCKYOU_MINI`を切り出し、`world.ts`/`trainingRange.ts`双方が参照。

### B-2. 3つのコンソールUIでコードが大量に重複 〔優先度: 中(規模大)〕〔対応済み〕

- 該当: `src/ui/terminal.ts` / `src/ui/trainingConsole.ts` / `src/ui/defenseConsole.ts`
- `print` / `printError` / `clearScreen` / `applyMode` / `reflectDraft` / モード切替配線 /
  モバイル実行・削除ボタン配線 / autoGrow・CommandBuilder のセットアップが、3クラスでほぼ同一。
  特に Terminal と TrainingConsole は `dispatch`(slowPrint判定→runLine→再フォーカス)まで瓜二つ。
- 対応案: 共通の基底クラス(または委譲するヘルパ)に「画面出力・入力欄・モード切替」を寄せ、
  各コンソールは固有部分(コマンドセット、開始時のバナー、完了演出)だけ持つ形にする。
  規模が大きいので、挙動を変えずに1クラスずつ移す方針が安全。
- 対応: `src/ui/consoleBase.ts`に抽象基底クラス`ConsoleBase<TEl>`を新設し、
  print/printError/clearScreen/focus/setupModeToggle/applyMode/reflectDraft/onKeyDown(既定のEnter処理)/
  submitCurrentInput(既定実装)とコンストラクタの共通配線(autoGrow・キー入力・モバイル実行/削除ボタン)を集約。
  `buildCommandSpecs`/`submitLine`はコンソールごとに実装が大きく異なるため抽象メソッドとしてサブクラスに残した。
  Terminal固有の`shortcutsEl`トグルは`onModeApplied`フック、`dispatchHadError`計上は`printError`のオーバーライドで対応。
  DefenseConsole→TrainingConsole→Terminal(差分が最も多いため最後)の順で1クラスずつ移行し、
  各段階で`npm test`/`npm run build`に加えてPlaywrightでdevサーバーを実機操作して確認済み
  (防御ボス戦のps実行とパーツ選択、訓練nmapドリルの完全クリア、本編オンボーディングのssh接続・
  パスワードマスク・パーツ選択切替・Tab補完・↑履歴・cd/cat/submit正解までの一連の操作でJSエラーなし)。

### B-3. `sleep` ヘルパが4ファイルで個別定義 〔優先度: 低〕〔対応済み〕

- 該当: `src/commands/attack.ts:5` / `src/commands/misc.ts:4` / `src/commands/network.ts:4` /
  `src/main.ts:327`
- まったく同じ `sleep(ms)` が4回定義されている。共通ユーティリティ(例 `src/util/sleep.ts`)へ。
- 対応: `src/util/sleep.ts`に切り出し、4ファイルとも参照するよう変更。

### B-4. `main.ts` の `buildLayout` 戻り値が60行超のインライン型 〔優先度: 低〕〔対応済み〕

- 該当: `src/main.ts:51-112`
- 巨大なインラインのオブジェクト型リテラルで可読性が低い。named interface に切り出すと、
  `main()` 冒頭の分割代入との対応も追いやすくなる。
- 対応: `AppLayout` interfaceへ切り出し、`buildLayout(root: HTMLElement): AppLayout`に変更。

### B-5. gobuster訓練のwordlist指定がパスワード辞書 〔優先度: 低(リアルさnit)〕〔対応済み〕

- 該当: `src/missions/trainingManager.ts`(gobusterドリルの `syntax`)
- `gobuster dir ... -w /usr/share/wordlists/rockyou-mini.txt` を提示しているが、rockyou系は
  パスワード辞書で、ディレクトリ探索には dirb/dirbuster 系の辞書を使うのが実機の常道。
  gobuster実装は `HostDef.webPaths` を使い、VFSのwordlistは読まないため機能上の問題はないが、
  「なるべくリアルに」の方針からするとチグハグ。
- 対応案: 訓練VFSにディレクトリ探索用の辞書(例 `common.txt`)を用意し、syntaxもそちらを指すよう変更。
- 対応: `trainingRange.ts`に`common.txt`(dirb/common.txt相当の簡易辞書)を追加し、
  gobusterの3ドリル全ての`syntax`を`common.txt`参照に変更(hydraドリルの`rockyou-mini.txt`は
  当然そのまま)。実機でNo.1の詳細画面に`-w /usr/share/wordlists/common.txt`が表示されることを確認済み。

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

### C-1追. 「ミュート自動再生」自体が拒否される環境で、ENTER以外の操作では鳴らなかった 〔対応済み〕

- 該当: `src/main.ts` `setupTitleScreen`の`unmute`ハンドラ
- C-1対応後も再現: 環境によっては「音ありの自動再生」だけでなく「ミュートでの自動再生」も
  拒否され、`titleBgm`が`paused`のまま止まる。この状態で`document`の`pointerdown`/`keydown`
  (`unmute`)が発火しても`muted = false`にするだけで`play()`を呼び直していなかったため、
  実際には音が出なかった。ENTERボタンのクリックハンドラだけが`paused`なら`play()`を
  再試行するフォールバックを持っていたため、**ENTERタップだけ特別に鳴り、それ以外の
  最初の操作(画面クリック等)では鳴らない**という偏った挙動になっていた。
  Playwrightで`--autoplay-policy=user-gesture-required`環境を再現し、
  修正前は画面クリックだけでは`paused: true`のまま/修正後は`paused: false`になることを確認済み。
- 対応: `unmute`ハンドラ内でも`titleBgm.paused`なら`play()`を再試行するようにし、
  ENTERタップ時のフォールバックと同じロジックに揃えた。
