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

### A-4. `recordDiscoveredAnswers` にコマンド出力の偽造穴がある 〔優先度: 低〕〔未対応〕

- 該当: `src/state/gameState.ts` `recordDiscoveredAnswers` + `src/ui/terminal.ts` の `print` 配線。
- 画面に出た行を無差別にスキャンして「発見済み回答」に記録するため、`grep <答え> <外れファイル>`
  の "見つからなかった" メッセージや `echo <答え>` でも、その文字列が画面に出れば発見済みになる。
  本来は「ファイル内容として観測した」ときだけ記録されるべき。
- Phase 4 で True End の証拠観測(`observeEvidence`)は同じ穴を避けるため `ctx.printContent()`
  (= `cat` と `grep` ヒット行だけ)に配線した。`recordDiscoveredIps` / `recordDiscoveredAnswers`
  も同様に `printContent` 側へ寄せれば塞げるが、こちらは実害が小さい(答えチップが少し早く
  出るだけ)ため今回のスコープ外。着手時は `terminal.ts` の `scanLine` 呼び出しを
  `print`/`printError` から外し `printContent` へ移すだけで済む。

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

## D. 実プレイレビュー(2026-07-29、ストーリー一回通しプレイ)

タイトル→ミッション0/0.5→訓練0→ミッション1・2→追加調査→shadow-net依頼→ミッション4(ショック演出・ボス1)→
裏バイト①〜⑦(ボス2「なりすまし」・ボス3「幾重の永続化」含む)→ラスボス(バッドエンドルート)まで、
ブラウザ操作で通しプレイして見つけた点。観点は「操作性」「面白さ(難易度・演出)」「意図しない挙動」。

### D-1. BANKアイコンが¥(円)表記になっていた 〔対応済み〕

- 該当: `index.html`(デスクトップアイコン)、`src/main.ts`(ハンバーガーメニューの`BANK`項目)。
- 舞台設定・BANK画面本体(残高・生活費ゲート・入出金履歴)は全て`£`(ポンド)で統一されているのに、
  アイコンの通貨記号だけ`&#165;`(¥)になっていた。実機プレイで気づいた表記ゆれ。
- 対応: 両箇所とも`&#163;`(£)に変更。`npm test`/`npm run build`で確認済み。

### D-2. `missions`コマンドが受信トレイのゲーティングを無視して全ミッションを表示する 〔重要・要対応〕〔対応済み: 2026-09-06〕

- 該当: `src/commands/mission.ts`の`missionsCmd`(`ctx.missions.missions.filter((m) => m.kind !== "info")`
  で`kind`だけを見て回すループ)。
- 実プレイで確認: **ゲーム開始直後、ミッション0を受諾しただけの状態**でTERMINAL上で`missions`を打つと、
  `requiresMissionId`によるMAILの受信トレイゲーティング(README「受信トレイのゲーティング」、
  チュートリアル系ミッションを1つずつ順番に見せる設計)を完全に無視して、**まだ受注どころか
  存在すら知らないはずの全ミッション**(訓練0〜ラスボスまで、裏バイト①〜⑦、ボス2・3訓練を含む)の
  タイトルと詳しいbriefing(接続先IP、hydraの辞書ファイル名、`sudo -l`を確認しろ、といった
  攻略手順そのもの)が一括で流れる。「決着: 最終局面」の説明文(「偽装・重複・多重の永続化——
  これまで見てきた手口が、まとめて仕掛けられている」)まで表示され、終盤の展開を序盤で読めてしまう。
- MailViewのゲーティング(`isVisible`)は入念に実装されている一方、TERMINAL内コマンドの`missions`/
  `mail`(README L52, 111で案内されている正規の操作)がその制約を素通りしているため、
  「MAILは1通ずつ見せる」という設計意図と「TERMINALで`missions`と打てば実は全部見える」という
  実装が矛盾している。ヘルプ画面(`help`)でも`missions`は「ミッション一覧と進捗を表示する」としか
  書かれておらず、ネタバレの危険は一切警告されない。
- 対応案(要相談): `missionsCmd`のフィルタ条件に、MailViewの`isVisible`相当のゲーティング判定
  (`requiresMissionId`の前提ミッション完了チェック)を追加し、「まだ受信トレイに出ていない
  ミッションは`missions`にも出さない」に揃える。
- 対応(2026-09-06): 判定ロジックを`MissionManager.isInboxVisible(missionId)`に切り出し、
  `MailView.isVisible`はそこへ委譲、`missionsCmd`のフィルタにも同じ判定を追加した。テストモード
  (`teston`)の解除フラグも`MissionManager.testModeUnlockAll`へ移して両者が共有する。
  `mail`コマンドは`accepted && !completed`のみを表示し、未表示ミッションは`accept`できない
  (呼び出し元はMailViewのCTAのみ)ため素通しの余地はなく、変更不要と判断した。
  ユニットテスト(`src/commands/mission.test.ts`)+ devサーバー実機で確認済み。

### D-3. ミッション2「特権昇格」だけ報酬(£)が発生しない 〔要検討〕〔対応済み: 2026-09-06〕

- 該当: `src/missions/missionManager.ts`の`completeRootEscalation()`(1193行目付近)。
  `submit`を経由する他の全ミッションは`config.reward`があれば`ctx.bank.deposit(...)`で入金されるが、
  `privilege-escalation`(ミッション2)は`sudo find … -exec /bin/sh` / `sudo su`成功時に
  `completeRootEscalation()`が呼ばれるだけで、`completed = true`にして`notifyCompleted`を呼ぶ以外
  何もしない(入金なし、CHATメッセージなし)。
- 実プレイで確認: BANKの入出金履歴を確認すると、ミッション0(+£20)・0.5(+£30)・1(+£300)・
  追加調査(+£350)・shadow-net(+£450)・ミッション4(+£400)……と全ミッションに報酬行があるのに、
  **ミッション2の行だけ存在しない**。nmap→hydra→ssh→sudoの脆弱設定悪用という、序盤で最も
  複合的なスキルを要求するミッションが無報酬なのは、他ミッションとの釣り合いが取れていない
  (単発の軽作業である裏バイト①ですら+£150ある)。
- 対応案: `completeRootEscalation()`にも他ミッション同様の報酬入金(・CHATへの称賛メッセージ)を
  追加する。ゲームバランス(意図的に無報酬にしている可能性もゼロではない)に関わるため、
  ユーザー確認のうえ対応する前提でメモに留める。
- 対応(2026-09-06、ユーザー承認済み): `Mission`直下に`reward?: { amount, label }`を追加し
  (submit以外の経路で完了するミッション用。submitミッションは従来どおり`submit.reward`。
  金額とラベルを1オブジェクトにして「片方だけ設定」を型で防ぐ)、
  `privilege-escalation`に`reward: { amount: 500, label: ... }`を設定。`completeRootEscalation()`は完了させた
  `Mission`を返すようにし、入金は呼び出し元(`src/commands/attack.ts`)が戻り値を見て行う
  (`MissionManager`をbank非依存に保つ既存の役割分担に合わせた)。金額は複合手順を要する
  序盤ミッションのためログ直読み系(£300〜£450)より上の£500。CHATメッセージはPhase 5で
  依頼者をMayaへ書き替える際に作り直すため今回は追加しない。

### D-4. ミッションをまたいだSSHセッションの持ち越しで、序盤チュートリアル直後に詰まりやすい 〔要検討〕

- **対応済み（2026-12-26 確認）**: 2026-07-31 に `Terminal.startMission` へ `session.resetToBase()` が入り、
  新しいミッションはローカルから始まる。以下は修正前の記録。

- 該当: `src/shell/interpreter.ts`のセッション状態(意図的にミッションをまたいで保持する仕様、
  README「ターミナルのセッション(仮想ファイルシステム・SSH接続状態など)は画面切り替えの間も
  保持され続ける」)。
- 実プレイで再現: ミッション0(oliver-test へssh)→ミッション0.5(exitせず続けて oliver-archive へssh、
  ネストが2段になる)の流れをチュートリアル通りに進めると、ミッション1「至急: 不正アクセスの調査依頼」
  開始時点でまだ2段ネストしたSSHセッションの中にいる。ミッション1の`/var/log/auth.log`はローカルの
  kaliマシン側のファイルのため、`cat /var/log/auth.log`が`No such file or directory`になり、
  `exit`を**2回**打ってようやく解析できるようになる。同様の現象はミッション4
  (`repeat-offender`、直前のshadow-net依頼でdropzoneに接続したまま)でも発生した。
- 現状ゲームはどちらのミッション文面(「端末に接続し、/var/log/auth.logを解析して」等)にも
  「ローカルに戻る」ことへの言及がなく、`exit`操作自体もどのチュートリアルでも明示的に教えていない
  (ミッション0のy/nチュートリアルは`ssh`を教えるが`exit`は出てこない)。プレイヤーがこの構造
  (kali→oliver-test→oliver-archiveと2段ネストしている)を把握していないと、なぜエラーになるのか
  分かりにくく、初心者ほど詰まりやすい難易度スパイクになっている。
- なお、この「答えの手がかりが直接分からない」場面(このD-4の他、裏バイト③でsshのユーザー名
  `archive`がメール本文になくD-2の`missions`コマンドを打たないと分からない、ラスボスで
  `sshd`と紛らわしいポート22への接続が悪性かどうかゲーム内情報だけでは確証が持てない、等)は
  すべて`missions`/`mail`コマンド(D-2)を能動的に打てば解決する設計にはなっている。ただし
  `MissionNav`(手順ナビ小窓)が自動表示されるのはミッション0・0.5・訓練0・`defense-drill-1`の
  4件のみ(`src/main.ts`の`NAV_MISSION_IDS`)で、それ以外(裏バイト全般・shadow-net依頼・
  ボス2/3等)は「困ったら`missions`/`mail`を打つ」という操作自体をプレイヤーが自発的に
  思いつく必要がある。D-2を対応する際は、この「困ったときの調べ方」の導線をどう残すかも
  併せて検討したい。
- 対応案(いずれか、要相談): (a) ミッション1・4等「ローカルマシンの調査」ミッションの briefing に
  「(リモート接続中なら`exit`で抜けること)」と一言添える、(b) `cat`/`grep`等が
  `No such file or directory`を返す際、現在remoteセッション中であれば`exit`を促す一言を
  添える(ヒント表示)、(c) 現状維持(「セッションが継続する」というリアルさを優先し、
  詰まりも含めて学習させる)。ゲームバランス・意図に関わる判断のため実装せずメモに留める。

### D-5. 良かった点(参考、崩さないよう記録)

- ミッション0のy/nチュートリアル(実際に1コマンドずつ実行させながら進める形式)は初心者に非常に親切で、
  途中で詰まる要素がなかった。
- ミッション2のroot取得直後の「パーツ選択が反応しない」演出→1コマンド打つと復帰、という
  記憶シャッフルの見せ方は説明文だけに頼らず体感させる作りで分かりやすかった。
- ボス1〜3・ラスボスの調査(ps/ss/crontab -l)→対応(kill/block/remove)の流れはテンポが良く、
  「対応成功」演出も歯切れが良い。**ただし**タイマー(72〜100秒)の余裕については、今回は
  各シナリオの正解(悪性PID・IP・永続化ID)を`src/defense/engine.ts`で事前確認した状態、または
  直前のボスと同型のシナリオへの対応後に挑んでおり、45〜60秒残して勝利している。初見でps/ss/
  crontab -lの出力を読んで判断する場合の余裕は未検証で、この行の評価は割り引いて読んでほしい。
- タイプライター演出(nmap/hydra/gobuster等)は画面タップで即座に全文表示へスキップできる仕様
  (README記載)を実際に確認できた。動作自体は問題ないが、スキップ用のボタンや「タップでスキップ
  できます」的な視覚的ヒントが一切ないため、知らないプレイヤーは毎回律儀に数秒〜十数秒の文字送りを
  待ち続ける可能性が高い(特にhydra No.2/No.3のような辞書が長いドリルや、訓練モードで同じツールを
  何度も打ち直す場面でテンポを削ぐ)。
- 裏バイト①〜⑦を通した隠しファイル(`.internal_note.log`、`.archive_notes`)の発見は、
  素通りしても支障がない設計のおかげで気づいた時の満足感が高い。
- MISSION CLEAR演出→CHAT/BANKへの自動連動は、実際に触ると期待通りの一体感があった。

### D-6. 未検証の範囲(次回持ち越し)

- **注記(2026-09-06、Phase 2)**: 以下のエンディング関連の記述は旧実装(`endingFlags` /
  `advancedPlayerFlags` / `isTrueEndReachable()`)前提であり、Phase 2 でこれらは撤去済み。
  現状 `resolveEnding()` で到達できるのは NORMAL のみ(TRUE は Phase 4+5、SUCCESSOR/CONTRACTOR は
  Phase 5)。この項目の検証は該当フェーズの実装後に仕切り直す。
- (旧記述) 3エンディングのうち今回確認できたのは「バッドエンド」(裏バイト⑦まで完了させたルート)のみ。
  「通常エンド」「trueエンド」は未検証。
- 防御コンソールの敗北(タイムアップ)→リトライ/退出のフローは未検証。
- モバイル幅(700px以下)でのソフトキーボード表示中の実際の挙動(直近のコミットで対応済みとのこと)は、
  実機のソフトキーボードがないため今回のブラウザ操作では検証できていない。

### D-7. dev サーバーの HMR WebSocket がこの環境で機能しない 〔開発環境の注意、対応不要〕

- 症状: `npm run dev` 中、ブラウザコンソールに `SyntaxError: Failed to construct 'WebSocket':
  The URL 'ws://localhost:undefined/...' is invalid`。Vite の HMR クライアントがポートを
  解決できていない(この環境のネットワーク構成起因、コード側の問題ではない)。
- 影響: ファイルを変更しても**ページが自動更新されない**。`createInitialFileSystem()` や
  `main()` の初期化は1回きりなので、古いモジュールのままの画面を見続けることになる
  (Phase 4・Phase 5 の smoke でそれぞれ1回ずつこの罠にはまった)。
- 対処: dev で動作確認する時は、コード変更のたびに**ブラウザを明示的にハードリロード**する
  (URL に `?v=N` を付け替える等)。`await import('/src/....ts?t=' + Date.now())` で
  モジュール単体を新規ロードして中身を確認するのも有効。
- 関連(2026-09-06、Phase 5 Step 5 unit 1 の smoke で判明): タイトル画面の隠しコマンド
  `teston` を CDP のキーボード入力(ブラウザ自動化の `type`)で送っても `document` の
  keydown リスナーに届かず**発火しないことが多い**(何度か撃つと稀に通る程度)。
  コンソールから `for (const ch of 'teston') document.dispatchEvent(new KeyboardEvent('keydown', {key: ch, bubbles: true}))` を実行すると毎回確実に有効化される
  (`.title-heading--test-mode` が付き、タイトル文字が赤くなる)。ENTER ボタンの
  クリックも自動化の座標クリックだと空振りしやすいので、`[...document.querySelectorAll('button')].find(b => /ENTER/i.test(b.textContent)).click()` が確実。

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

---

## E. パーツ選択の自由入力撤去（2026-09-08）後の残課題

「コマンド名検索欄・スロットの自由入力欄を撤去し、画面で見た値のタップ選択に一本化」した
（`fffc4e8`）際に、後で検討・確認が必要と判断した項目。着手したらチェックを付ける。

### E-1. `curl`/`gobuster` の URL パス自由入力を残してよいか 〔要確認〕

- `grep` の検索パターンと同じ理屈（読み取った語で探す類はチップに収まらない）で、
  `curl`/`gobuster`/`wget`/`nikto`/`sqlmap` の URL は自由入力を据え置いた。
- Hiro が明示したのは `grep` のみ。URL もチップだけにするなら、gobuster が発見した Web パスを
  記録する仕組み（`discoveredWebPaths` 相当）を足して `http://<IP>/<発見済みパス>` を候補に出す
  必要がある。現状そこまではやっていない。

### E-2. True/Successor の隠し探索をパーツ選択だけで完走できるか実機未確認 〔要検証〕

- **到達できることを確認（2026-12-26）**: `src/ui/tapOnlyPlaythrough.test.ts` で、パーツ選択の候補だけを使い
  `trueEvidence` 4条件と `successorTrace` 3条件が揃うことを確認した。画面を操作して True End まで通すプレイと、
  AEGIS Final の `probe` → `stage` → `connect` は未確認。

- `ls -a` reveal のロジック（`SessionState.revealHidden`/`isHiddenRevealed`）はユニットテスト済み。
  independent（パーツ選択固定）でも `/mnt/runtime/.cache/71/.text` などへ到達できる設計。
- ただし `docs/07` の隠し探索フローを深い階層まで実プレイで通す確認は未実施。
  True End 到達を一度パーツ選択のみで検証すること。

### E-3. `ls -a` reveal はセーブに残らない・ミッション再開でリセット 〔仕様として許容、要記録〕

- reveal 状態は `SessionState`（セーブ非対象）。セーブ→再開、または同ミッションの
  TERMINAL 開き直し（`resetToBase`）で失われ、再度 `ls -a` が必要。
- 挙動として軽微だが、「一度見た隠しファイルがチップから消えた」と混乱する可能性はある。
  永続化するなら `GameState` 側に持つ設計変更が必要。

### E-4. 「ターゲット」タブの `ssh` 用チップが `user@` 抜き 〔軽微〕

- **対応済み（2026-12-26）**: タブの IP を選ぶと、`ssh` の候補にある `user@IP` 表記で入る。あわせて、ログイン名が
  `user` 以外のホストで候補が誤っていた問題と、g03 / g04 / shadow-contact でログイン名を入る前に知る方法が
  無かった問題も直した（依頼メールに `user@IP` を記載）。

- タブには生の IP（`10.0.2.50`）が並ぶ。`ssh` のスロットに入れると `ssh 10.0.2.50` になり
  `user@` 抜けで失敗する。`ssh` スロット自身のチップは `user@10.0.2.50` で正しい。
- 直すなら、選択中コマンドが `ssh` のときだけタブの IP を `user@<IP>` 表記にする。

### E-5. `report` のトークン抽出ヒューリスティックの閾値 〔将来のドリル追加時に注意〕

- `TrainingConsole` の `extractAnswerTokens` は「数字を含む / パス / 6文字以上」で拾う。
  ポート番号・パス・パスワードは拾えるが、`ssh` / `ftp` のような短い英字だけの答えは弾かれる。
- 現行ドリル（nmap=ポート番号、gobuster=パス、hydra=パスワード）は問題なし。
  短い英字答えのドリルを足すときは閾値を見直すこと。

### E-6. `sudo`/`hydra` の自作コマンドは組み立て不可 〔Hiro 了承済み・記録のみ〕

- 自由入力を撤去し、固定の選択肢（`sudo -l` / `sudo find ...`、hydra のワードリスト定型）
  のみになった。将来テンプレート外の `sudo`/`hydra` 呼び出しを要求するミッションを作る場合は
  そのミッション用の選択肢を `parts` に足す必要がある。

### E-7. HELP 画面（コマンドマニュアル）の検索欄は未変更 〔要確認〕

- 今回撤去したのは COMMAND BUILDER の検索欄のみ。`src/ui/helpView.ts` のマニュアル画面の
  「コマンド名で検索」欄はそのまま。あれもリファレンス閲覧なので残す想定だが、Hiro 確認待ち。

### E-8. `cd ../..` / 多段パスはパーツ選択では不可 〔仕様として許容〕

- 1階層ずつの移動になる（`..` チップは有効）。tap 設計上は許容範囲。
