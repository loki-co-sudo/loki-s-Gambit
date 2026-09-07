# Loki's Gambit

ハッキング（攻撃）・ディフェンス（防衛）・ログ解析（調査）をテーマにした、スマートフォン対応のCUI（ターミナル風）シミュレーションゲーム。

メイン画面は「メールボックス」。届いたメールを開いてミッションを受諾すると、その依頼内容がターミナルに流れ込んできて、そこからプレイヤーの操作(仮想ファイルシステム上のログ調査、Kali Linuxのペネトレーションテストツールを模したコマンドでの侵入・特権昇格など)が始まる。

## 技術スタック

- TypeScript (Vite, ビルドツールとして採用)
- ターミナルUIは自作（`xterm.js` は不使用）。仮想ファイルシステム・パスワード入力・ソフトキーボード対応など、ゲーム固有の挙動を細かく制御するため
- PWA (Web App Manifest + Service Worker) 対応。ホーム画面への追加・オフライン起動が可能
- ファビコン／アプリアイコンは北欧神話のロキをモチーフにした角付き兜のシルエットを、マトリックス風グリーン(`#39ff6a`)で表現（`public/favicon.svg` が元データ、`public/icons/` にPNG各サイズを配置）
- BGMは音源ファイルを持たず、Web Audio APIのオシレーターでその場で合成する手続き的(procedural)生成（`src/audio/bgm.ts`。詳細は下記「BGM」参照）
- テスト: Vitest

## セットアップ

```bash
npm install
npm run dev      # 開発サーバー (http://localhost:5173)
npm test         # テスト実行
npm run build    # 本番ビルド (dist/ に出力)
npm run preview  # ビルド結果をローカルで確認
```

## ディレクトリ構成

```
src/
  fs/         仮想ファイルシステム(VFS)と初期データ(ログ・ヒント・ホスト定義、練習用サーバー・target-serverのファイルシステム、TRAININGモード専用のホスト/VFS)
  shell/      トークナイザ・コマンドインタプリタ・セッション状態
  commands/   各コマンドの実装 (ls, cat, nmap, ssh, sudo, hydra, ...)、TRAININGモード専用コマンド(report/help)
  missions/   ミッション管理(進捗・フラグ判定・メール本文)、チャット(ChatManager)・銀行口座(BankManager)・ニュース(NewsManager)・トレーニングドリル(TrainingManager)の各データモデル
  defense/    防御パート(インシデントレスポンス)のコアループ・専用コマンドセット
  state/      GameState(上級者フラグ・検知ゲージ・防御シナリオ進行度等、新規状態の集約先。詳細は下記「状態管理」参照)
  ui/         メール画面(MailView)・チャット画面(ChatView)・銀行画面(BankView)・ニュース画面(NewsView)・トレーニング画面(TrainingView)・デスクトップ画面(DesktopView)・ターミナルUI・防御コンソール・トレーニングコンソール・パーツ選択UI(CommandBuilder)・マトリックス背景・ショートカットバー
public/       manifest.json, service-worker.js, favicon.svg/ico, apple-touch-icon.png, icons/(PWAアイコン)
```

## ゲームシステム(タイトル → デスクトップ → メール → ターミナル)

- 起動直後は **タイトル画面**。ボタンは **NEW GAME**(常時)と **CONTINUE**(オートセーブがある時だけ表示、`docs/15` item 11)。
  - **CONTINUE**: 直前のセーブを復元して続きから。
  - **NEW GAME**: 潜り込み演出のあと、**いつものターミナル画面に寄せた識別名入力画面**(`#name-terminal`)へ。イントロ行(セーブがある時は上書き警告)→ `identify:~$` プロンプト → Enter でデスクトップ起動へ。空欄なら既定表記のまま。入力名は `GameState.data.playerName` に入り、次の3か所に織り込まれる(空文字なら従来どおり匿名):
    - デスクトップ起動ログの `Loading user session: <名前>... OK`(`DesktopView.bootAndShow(sessionUser)`)
    - M13 CORRELATION の `assessment.md`「出典」節 —「同一の外部協力者(handle: <名前>)から報告された」(`createCorpsecFusionFileSystem(playerName)`。SSH 時に `ctx.gameState.data.playerName` を渡す)
    - ショック後に出現する CONTROL ログの最終行 —「subject resumed. operator handle: <名前>.」(`controlSessionLog(playerName)`)
- CONTINUE / NEW GAME どちらを押しても、**「サイバー空間に潜り込む」演出**が2段階で再生される(`prefers-reduced-motion`設定時は全てスキップして即座に遷移する):
  1. **diving(~1550ms)**: 画面中心から放射状に粒子が飛び出す「トンネルを飛び抜ける」表現(`MatrixRain.accelerate`/`drawDiveFrame`)。速度は一瞬で最大にならず`diveRampMs`(既定1200ms)かけてじわっと立ち上がり、画面の縁を暗くするビネット(`.title-view::after`)が中心に向かって閉じていくことでトンネルが画面いっぱいに広がる。**diving開始の瞬間から文字が途切れず流れ続けるよう、粒子の初期位置を中心付近だけでなく画面全域(中心〜外縁)にあらかじめ分散させてある**(全粒子が中心付近から発生すると、外側へ広がりきるまでの間画面の大部分が文字のない「隙間」になってしまうため)。
  2. **fading(~600ms)**: トンネルが画面を満たした状態から`.dive-fade`でゆっくり暗転し、タイトル画面を隠してデスクトップ画面の起動シーケンスへつなぐ。
- 続いて **デスクトップ画面**(`src/ui/desktopView.ts`)が表示される。「LOKI OS v3.1.4 booting...」のような簡易ブート文言が数行流れた後(`DesktopView.bootAndShow`)、PCのデスクトップのようにアイコン(**MAIL / CHAT / BANK / NEWS / TRAINING**)とタスクバー(常時更新される時計付き)が現れる。**PCが起動する感じ**を演出するための画面で、まだ何のアプリも開いていない状態を表す。ブート文言のオーバーレイは`pointer-events: none`にしてあり、表示中でも下のアイコンへのタップは妨げない。
- デスクトップの「MAIL」アイコンをタップすると、そこで初めて今までの **MAIL**(受信トレイ)アプリ画面に切り替わる。一般的なメールアプリを模したUI(送信者アイコン・件名・プレビュー・時刻、未読は太字)で、各ミッションが1通のメールとして届く。
- メールを開くと本文(依頼内容のストーリー)が表示され、本文中の「▶ ミッション開始」リンクをクリックするとミッションを受諾できる。受信トレイは一般的なメールアプリと同様、**新しいメールが上にくる順**で並ぶ(`MailView`が`mail.displayOrder`で降順ソート。表示用の`mail.timestamp`文字列とは独立管理、詳細は後述)。
- **受信トレイのゲーティング(2026-07-27実装)**: `Mission.requiresMissionId`で指定した前提ミッションが完了するまで、そのメールは受信トレイに表示されない。**判定ロジックは`MissionManager.isInboxVisible`に一本化しており(2026-09-06、`fixメモ.md`「D-2」対応)、MAILの受信トレイ(`MailView.isVisible`)とTERMINALの`missions`/`mail`コマンドが同じ判定を共有する**(以前は`missions`コマンドがゲーティングを無視して全ミッションのbriefingを表示していた)。**現状の前提関係(2026-09-06 Phase 5 Step 2+3 で設計資料v2 `docs/03` の Chapter 1〜7 順へ再構成)**。本編スパイン(すべて1本の `requiresMissionId` 鎖):
`onboarding`(M00、前提なし)→ `oliver-archive-hunt`(探索練習)→ `defense-tutorial`(訓練0)→ `log-analysis`(M01)→ `m02-open-port`(M02、本実装)→ `m03-first-report`(M03、本実装)→ `m04-exposed-repo`(M04)→ `privilege-escalation`(M06)→ `persistence-check`(Ch2 practice)→ `repeat-offender`(K01)→ `m08-incident-response`(M08、防御)→ `shadow-contact`(C01/M09)→ `k02-loki`(K02)→ `m10-malware-trace`(M10、本実装)→ `c02-owen-shaw`(C02、本実装)→ `m11-cat-and-mouse`(M11、本実装)→ `k03-old-habits`(K03、本実装)→ `m12-defense`(M12、防御、本実装)→ `m13-correlation`(M13、本実装)→ `k04-the-gambit`(K04、防御=ショックボス、本実装)→ `m14-web-incident`(M14、本実装)→ `m15-privilege-ii`(M15、本実装)→ `m16-forensics`(M16、本実装)→ `c03-aftermath`(C03、本実装)→ `c04-temp-alliance`(C04、本実装)→ `final-showdown`(FINAL)。
- **仮ミッション(`src/missions/placeholderMissions.ts`)**: v2 スロットのうち未実装のものは「グラフのノード」として置く仮ミッション。TERMINAL 系は `submit done` で通過。本文に「未実装」と明記。Step 5 で1本ずつ本実装へ差し替える。防御系(M08/M12/K04)はすべて本実装へ移行済み。M14〜M16 / C03 は `chapter6.ts`、C04 は `chapter7.ts` で本実装へ移り、**v2 のミッションスロットはすべて本実装済み**(`PLACEHOLDER_MISSIONS` は空配列)。
- **本実装済みのスロット**: M02 OPEN PORT / M03 FIRST REPORT(`src/missions/chapter1.ts`、依頼者 Maya Whitmore、Phase 5 Step 5 unit 1)。以降の unit も `chapterN.ts` の形で仮ミッションを差し替えていく。
- **枝(スパイン外)**: Gareth chain(`src/missions/chapter2.ts`、依頼者 Gareth Vane。`g01-easy-money`(G01)は `m04-exposed-repo` を前提に開始 → `g02-recon` → `g03-directory` → `g04-foothold`(G04)。その先の `g05-final-key`(G_KEY、`src/missions/chapter7.ts`)は `c04-temp-alliance` 完了 **かつ** `g04-foothold` 完了で Ch7 に出現し、完遂すると CONTRACTOR ルート確定)。訓練 `defense-drill-1`(前提: `defense-tutorial`)、`defense-drill-2`/`defense-drill-3`(前提: `repeat-offender`)。flavor mail 群。いずれも本編進行の前提にはならない(受けなければ降りられる off-ramp)。
- **CONTRACTOR ルート安全柵**: Ch2 の Gareth 案件(G01〜G04)を全部完遂しても `garethChainStatus` は `active` までで、CONTRACTOR route lock はしない(`resolveEnding` は `normal`)。CONTRACTOR は Ch7 の正式な G_KEY(`g05-final-key`、`chapter7.ts`)を完遂したときだけ確定する。G_KEY の `submit.onCorrect` が `openGarethFinalOffer` → `lockContractor`(`src/state/routeDecision.ts`)を通す(`docs/16` ルート安全柵)。旧 `gig-osint-intake`〜`gig-final-handoff`(`handler@shadow-net.onion` / `@meridian-research.biz` 送信元)ブロックは `missionManager.ts` から物理削除済み。
- グラフ検証は `src/missions/missionGraph.test.ts`(循環なし・前提実在・スパインの Chapter 順・枝のスパイン接続・`child.displayOrder > parent.displayOrder`・displayOrder 降順で `mail.timestamp` も新しい順)。
**この構成の狙い(旧記述)**: チュートリアル系ミッション(M00→探索練習→訓練0)を1つずつ順番に見せる導線。負けうる `defense-drill-1` は本編の前提にしない(詰み経路を作らないため)。
- **既読/未読はメールを開いたかどうか(`Mission.read`)で決まる**。ミッションを受諾したかどうか(`Mission.accepted`)とは独立しており、受諾前でも一覧で本文を開いた時点でそのメールは既読(太字が外れ、受信トレイのバッジ数から除外)になる。
- **flavor mail(読み物メール、2026-07-28新設)**: `Mission.kind: "info"`は受注・完了の概念を持たない読み物メール(`src/missions/flavorMails.ts`)。「▶ ミッション開始」のCTA自体が出ない。2つの用途がある: ①**ゲーム開始時点で既読の40通が受信トレイの一番下にまとまって並ぶ**(`displayOrder`を負の値にして`Mission`のdisplayOrder=1より必ず下に沈める)。「プレイヤーがストーリーを始める前からメールのやり取りがあった」という生活感を出す狙いで、送信者/件名を控えめな色にして(`.mail-row--info`)対応可能なメールと視覚的に区別する。②**本編ミッションの合間に未読で数通挟み**(`requiresMissionId`で通常のミッションと同じ仕組みでゲート)、ストーリーにごく薄く触れる(ロキの噂、主人公の変化を匂わせる知人からの一言など、ネタバレしない範囲)。**既読バックログ内の迷惑メール3通は「メールセキュリティ(MailGuard)」からの検疫通知に書き換えてある(2026-07-28修正)**: 主人公は情報セキュリティを仕事にする人物のため、詐欺メールを実際に開封した跡が残っているのは不自然、という実プレイのフィードバックへの対応。プロバイダ側のフィルタが検疫し、件名・送信元・検知理由だけを報告する体裁にすることで、削除して痕跡を消すのではなく「セキュリティ意識の高さ」を自然に表現している。
- **MailViewの「対応中スティッキネス」はaccepted && !completedの時だけ働く(2026-07-28修正)**: TERMINAL/DEFENSEを閉じてMAILタブに戻った際、受注中(対応中)のミッションはそのメール詳細に留まり続けるが、それ以外(未受注・完了済み・flavor mail)はタブ切り替えのたびに受信トレイの一覧へ戻る。以前は`!completed`のみで判定していたため、flavor mail(常にaccepted:falseで完了しない)を一度開くと、以後MAILタブに戻るたびに一覧へ戻れなくなるバグがあった(実機確認で発見)。
- 受諾すると自動的に **TERMINAL** 画面(ウィンドウ)が開く。**ミッション内容はMAIL側で確認できるため、TERMINALには自動表示しない**(本物の端末らしく、開いた時点ではバナー以外何も出さない)。依頼内容を思い出したい場合は `missions` コマンドでいつでも確認できる。パスワード等の接続情報は依頼メールの本文に書かれているため、`mail` コマンドで**受注中のミッションのメール本文**をいつでもTERMINAL内に呼び出せる(2026-07-28新設。狭い画面ではTERMINALウィンドウが背景のMAIL画面を覆ってしまい本文が読めなくなるための対応)。
- **ミッションの区切り(2026-07-28新設)**: **別のミッションへ切り替えるとTERMINAL画面がクリアされ**、`── ミッション名 ──`という区切りヘッダーが表示される(`Terminal.startMission`)。同じミッションを閉じて開き直す「再開」では画面はクリアされない(nmap結果やsubmit前の作業ログを保持するため)。**別のミッションへ切り替わった場合のみ、SSH接続状態や作業ディレクトリ等のセッション状態もリセットする(2026-07-31修正、ユーザー指摘: 前のミッションでssh接続したままの状態が次のミッションのTERMINALに引き継がれていた)**: `SessionState.resetToBase`(`src/shell/session.ts`)がリモート接続を全て閉じ(`popHost`を1件になるまで繰り返す)、`VirtualFileSystem.resetCwd`(`src/fs/vfs.ts`)でローカル(kali)側のカレントディレクトリもホームへ戻す。「再開」時はこのリセットも行われない(同一ミッション内の作業状態は保持)。
- **受注中のメールは受信トレイに戻さず表示し続ける(2026-07-28新設)**: MAILでミッションを受諾しても`▶ ミッションを再開する`のリンクがあるそのメール詳細画面のまま留まる(`MailView`)。TERMINALを閉じてMAILタブに切り替えても、受注元メールの本文(パスワード等)がそのまま見える。ミッションが完了すると自動的に受信トレイの一覧表示へ戻る。
- **各モードの初回ミッション向けナビゲーション窓(2026-07-28新設)**: 「序盤ミッションの難易度が高い」というフィードバックを受け、攻撃系の初回(ミッション0・ミッション0.5)と防御系の初回(`defense-tutorial`・`defense-drill-1`)では、TERMINAL/DEFENSE画面の左下に手順をステップ表示する小窓(`MissionNav`、`src/ui/missionNav.ts`)が自動で開く。内心モノローグ専用の`ThoughtWindow`と見た目は似せつつ独立したクラスで、演出のclear/hideに巻き込まれず、プレイヤーが閉じるボタンで能動的に閉じるまで表示され続ける。TRAININGモードは既存の「判断のポイント」カード等がすでにこの役割を担っているため対象外。**パーツ選択モードではCOMMAND BUILDERが画面の大半を占め、この窓のステップ一覧がコマンドチップの上に重なって操作を妨げてしまうため(実機確認で発見)、タイトルバー横の▼/▲ボタンでステップ一覧だけを折りたたみ、タイトルバーのみの高さまで退避できる**(既定は展開)。**ソフトキーボード表示中は窓ごと非表示にする(2026-07-29新設)**: モバイル幅では`.mission-nav-window`が画面幅いっぱいに広がるため、ただでさえ手狭なキーボード表示中の画面でTERMINALの出力・入力欄と重なり合い、「画面がごちゃっとしている」という実機スマホでのフィードバックがあった。`#shortcuts`・`.mode-toggle`と同じ考え方で`html.keyboard-open`時は`display: none`にし、キーボードを閉じれば元通り表示される。**`Mission.briefing`は具体的すぎるパス名を書かないよう統一(2026-07-31修正、ユーザー指摘)**: このナビ窓と`missions`コマンド(`src/commands/mission.ts`)は同じ`Mission.briefing`を表示元にしているが、以前は裏バイト③〜⑤等で`export/staff_directory.csv`や`home/staff/vault/access-note.txt`のような、本来`ls`等の探索で見つけるべき具体的なファイルパスがそのまま書かれていた(ネタバレになるという実プレイのフィードバック)。「目的+使うコマンド名+オプションの指定方法」に留め、探索対象の具体的な場所・ファイル名は書かないよう全ミッションのbriefingを見直した(接続先IP等、依頼メール本文で最初から明かされている接続情報はスポイラーではないため対象外)。**`incorrectMessage`/`incorrectChat`も同じ基準で見直した(2026-07-31追加)**: submitがパーツ選択モードで選択式になった(下記「入力方式」参照)ことで、おとりの選択肢を選んで誤答→この不正解メッセージを見る、という流れが以前よりずっと起きやすくなったため、`staff_directory.csv`・`firewall.conf`・`routes.txt`・`agent-brief.txt`・`final-manifest.txt`のような具体的なファイル名が書かれていた不正解メッセージも、briefingと同じく「台帳データ」「設定一式」「ネットワーク構成」等の一般的な言い方に統一した。
- 画面左上の**ハンバーガーメニュー(☰)**から `MAIL` / `CHAT` / `BANK` / `NEWS` / `TRAINING` / `TERMINAL` を選んでいつでも各画面を行き来できる(`#app-menu`、タップで開閉するドロップダウン)。アプリの種類が増えるほど横並びのタブバーでは幅を圧迫するため、開閉式メニューにしてある。一度受諾したミッションのメールを開き直した場合は、本文中のリンクが「▶ ミッションを再開する」に変わり、ブリーフィングの再送信はせずそのまま端末に切り替わる。
- 画面右上には、実在のLinuxターミナル(GNOME/GTK系)を意識した**最小化/最大化/閉じるボタン**(`.app-ctrl-btn`)を常設。最小化/最大化は見た目だけの装飾(機能は持たせていない)だが、**閉じる(×)ボタンは実際にアプリ全体を閉じてデスクトップ画面へ戻る**(`DesktopView.show`)。以前はMAIL等を開いた後にデスクトップへ戻る手段がなかったため、この導線を追加した。**TERMINALウィンドウ自身の最小化/最大化/ドラッグ移動は実際に機能する(2026-07-28新設、詳細は下記「TERMINALウィンドウの操作(ドラッグ・最小化・最大化)」参照)**。
- ターミナルのセッション(仮想ファイルシステム・SSH接続状態など)は画面切り替えの間も保持され続ける、単一の継続したセッション。
- MAIL/CHAT/BANK/NEWS/TRAININGはPCのデスクトップのように常時マウントされたままの背景画面同士で排他表示され(どれか1つだけが見える)、TERMINAL/TRAININGコンソールはその上に浮かぶOS風のウィンドウ(Linuxデスクトップ風のタイトルバー: アイコン+左寄せタイトル+右側の最小化/最大化/閉じるボタン)として重なる。**TERMINAL/防御コンソールが開いている間の背景は常にMAIL、トレーニングコンソールが開いている間の背景は常にTRAINING一覧になる**(どちらも「起動元の一覧画面」がウィンドウの外に見える形にすることで、閉じた時に迷わず元の場所へ戻れるようにしている)。**背景画面は暗くしたりぼかしたりしない**(素の見た目のまま透けて見える)。ウィンドウの外側の見えている背景部分、またはタイトルバーの閉じる(×)ボタンをタップすると元の一覧画面に切り替わる。ターミナル自体の見た目は本物の端末に寄せ、画面(出力)+入力行のみのシンプルな構成を保つ。**プロンプト+入力欄(`.input-row`)は`#screen`/`#defense-screen`/`#training-screen`自体の最終行として常駐しており、出力行と地続きに見える**(枠線・背景色を分けない)。コマンドを実行すると新しい行はこの入力行の直前に挿入され、入力行は常に画面最下部にとどまる。ソフトキーボード表示中だけ`.input-row--pinned`によりバー状に固定表示される(下記「モバイル対応」参照)。**手打ちモードの入力欄は`<input>`ではなく内容に応じて自動的に縦へ伸びる`<textarea rows="1">`(`src/ui/autoGrow.ts`)にしてある**。`<input>`のままだと画面端に達した文字が横スクロールでプロンプトの下に隠れて見えなくなってしまうため、本物の端末のように画面端で下段へ折り返す(Enterで送信、改行そのものは入力させない)。スマホの「実行」「削除」ボタンに幅を圧迫されて折り返しだらけにならないよう、収まらない時はボタン側を次の行へ逃がす(`.input-row`の`flex-wrap`)。

## CHAT / BANK / NEWS(業務チャット・銀行口座・ニュース)

MAILに次ぐ、デスクトップ上の3つの追加アプリ(いずれも読み物寄りの土台実装で、経済システムやチャンネル追加などの本格拡張は今後の相談事項)。

- **CHAT**(`src/missions/chatManager.ts` / `src/ui/chatView.ts`): Maya Whitmore(`maya`、Chapter 1 以降の業務依頼の主担当、Phase 5 Step 5)、Jack Mercer(`jack`、セキュリティとは無関係の古い友人。何も求めず自分のくだらない用事で連絡してくる「友人枠」、Phase 5 Step 5 unit 2)、社内セキュリティチーム(`# security-team`、Ch2 以降の未移行ミッションが使用中)、Nadia Clarke(`nadia`、Shadow Net の information broker / fixer。M09 SHADOW CONTACT / C01 NADIA の依頼者)、Owen Shaw(`owen`、ロンドン警視庁サイバー犯罪捜査班。C02 OWEN SHAW の依頼者)、Gareth Vane(`gig-broker`、技術仕事を仲介する独立ブローカー。Ch2 の G01〜G04 の依頼者。PROJECT 960 / ロキとは無関係、`docs/09`)の各チャンネル。Teams風にチャンネル一覧→メッセージ一覧の2階層UI。現状はNPCからの一方向メッセージのみで、プレイヤーからの返信機能はまだない(トーン調整パスで **Jack の開始 Opening だけ、主人公の短い返信を `fromName: "自分"` として既存のやり取りの形で表示**している)。各ミッション(`submit`)の結果に連動してメッセージが届く(`ChatManager.addMessage`、`commands/mission.ts`)。1つのクリアに依頼者と別の人物の両方が反応するケースでは、`MissionSubmitConfig.successChatExtra`(2チャンネル目、`successChat` の直後に発火)を使う(K02 LOKI: 依頼者=`security-team` と Nadia=`nadia`)。**`nadia` / `owen` は初回接触前は CHAT 一覧に出さない**(`ChatChannel.hidden`。最初の連絡が `addMessage` で届いた時点で現れる。「誰だ、この人」という初対面の感覚を残すため。`teston` では `revealAllChannels()` で全表示)。未読チャンネルはMAILと同様に強調表示され、開くと既読になる。
- **BANK**(`src/missions/bankManager.ts` / `src/ui/bankView.ts`): 所持金・入出金履歴を表示する銀行アプリ(**£、ポンド建て**)。各ミッション(`submit`)クリア時の報酬が自動入金される。**「生活費ゲート」の可視化(2026-07-28新設)**: design memo「バイトモード」の「1ヶ月分の生活費を稼ぐとメインシナリオが進む」構想の目標額(`BankManager.livingCostTarget`、暫定£3,000)に対する進捗を残高カードの下にバー表示する。本編ミッションの報酬だけではやや届かず、裏バイトに手を伸ばすと段階3〜4あたりで達成できる額に仮置きしてあり、「急いで稼ぎたいプレイヤーほど深入りする」という経済的圧力を"見える化"する狙い(advisor指摘: 未達時のペナルティやメインシナリオのゲーティングを伴うフル経済システムの実装は今後のスコープで、今回は可視化のみ)。
- **NEWS**(`src/missions/newsManager.ts` / `src/ui/newsView.ts`): 時系列のダミーニュース記事一覧。ストーリーに直接関係しない一般ニュース(天気・エンタメ・業界動向等)を中心に、「ロキ」の噂に触れる記事など世界観のフレーバーも軽く混ぜてある。現状は静的な固定記事のみで、ミッション進行と連動した動的更新はしていない。

## TRAINING(ツール別の練習モード)

ストーリーのミッションとは完全に独立した、**ツール1本ごとの練習専用モード**。ストーリー側は扱うツールが多く、チュートリアル内で全ツールの使い方を丁寧に教えきるのが難しいため、「メールで飛んでくる依頼をこなす」通常のゲームループとは別に、いつでも好きなタイミングでツールの使い方だけを練習できる場所として用意した。

- デスクトップ(またはメニュー)の **TRAINING** アイコンから、`TrainingView`(`src/ui/trainingView.ts`)を開く。**MAILの「受信トレイ」的なリストとは意図的に見た目を分けており**、ツールごとにセクション(`.training-tool-section`)を分けた上で、どのツールの練習かが一目でわかる、段階番号(No.1〜No.3)を掲げたパネルが並ぶダッシュボード形式(`.training-panel`)。配色もMAIL(ニュートラルなダーク)ともTERMINAL(グリーン発光)とも異なるアンバー系(`--training-accent`等)にして、視覚的にはっきり区別している。
- **ドリルの詳細画面(`buildDetail`)は「質素な説明文だけ」で終わらせず、作り込んだ構成にしてある**: ①大きなツールアイコン+ツール名/段階バッジ+タイトルの**ヒーローヘッダー**(`.training-hero`)、②「今回やるべきこと」を他より強く目立たせる**ミッションカード**(`.training-detail__section--objective`、🎯見出し、アンバーの縁取りとグロー)、③tier1のみ表示される完全初心者向けの**基礎知識カード**(`.training-detail__section`、🎓見出し)、④tier1の一部ドリルのみ表示される**判断のポイントカード**(`.training-principle-cards`、⚖️見出し。後述)、⑤実際に打つコマンドをターミナル風の**コードブロック**(`.training-syntax`、`$`プロンプト付き)として強調表示、という順に積み上げる構成。「▶ 開始する」ボタンもリンクではなくボタンらしい発光ボーダー付きの見た目にしてある。開始するとTERMINALと同じ浮き窓スタイルの**トレーニングコンソール**(`src/ui/trainingConsole.ts`)が起動する。
  - **2026-07-27改訂: ミッションカードを先頭に移動した**。初心者テストで「何をすればいいのか(目的)が分からない」「何をすれば正解か分からない」という詰まりが報告されたのを受け、詳しい説明より先に「結局何をするドリルなのか」が一目で分かることを優先する構成に変更した。
  - **判断のポイントカード(`decisionCriteria`、tier1の一部ドリルのみ)**: 「なぜこのポートがダメなのか」のような判断基準を、個別の答え(ポート番号等)は明かさずに一般化した視点として、✅(安全側)/⚠️(危険側)のインラインSVGアイコン付き対比カードで見せる。個別の答えに触れないのは、他tierの答えの先出し(ネタバレ)を避けるため。**nmap No.1・gobuster No.1に実装済み(2026-07-27、gobusterへ横展開)**。hydra No.1は「総当たりで一意に確定する」タスクの性質上、判断基準カードは設けていない。
- **ドリルの定義は`TrainingManager`(`src/missions/trainingManager.ts`)が持つ**(各ドリルは`icon`/`explanation`(tier1のみ)/`decisionCriteria`(tier1の一部)/`syntax`/`objective`のフィールドを持ち、詳細画面の各セクションに対応する)。各ツール(nmap/gobuster/hydra)ごとに**No.1(完全初心者向け)→No.2(中級)→No.3(終盤級)の3段階**を用意しており、`TrainingManager.isUnlocked`により**同じツールの1つ前の段階をクリアするまで次の段階はパネル上で🔒表示になり挑戦できない**(段階的に難易度を上げていく設計)。
  - **No.1はチュートリアル同然にくどいくらい丁寧に説明する**: そもそもそのツールが何のためのものか(ポートスキャナ/ディレクトリ探索/辞書攻撃とは何か)、コマンドの構文の意味、出力の読み方まで、完全初心者が迷わないレベルまで踏み込んで解説してから課題を出す。No.2以降は解説を大きく削り、実務のチケットに近い簡潔な指示だけにする。
  - **nmap**: No.1は`training-nmap-01`の3ポート中から公開ミス(MySQL:3306)を発見。No.2は`training-nmap-02`の6ポートからRedis(6379)を発見。No.3は`training-nmap-03`の10ポートからElasticsearch(9200)を発見する、より紛らわしい構成。
  - **gobuster**: No.1は`training-gobuster-01`の4パス中から`/backup-2024`を発見。No.2は`training-gobuster-02`の8パスから、紛らわしい200系デコイの中から`/internal-backup-2025`を発見。No.3は`training-gobuster-03`の11パスから、403のデコイに惑わされず`/.git`(実際の侵害事例でも頻出する典型的な致命傷)を発見する。
  - **hydra**: No.1は6件の辞書(`rockyou-mini.txt`)で`qwerty123`を発見。No.2は14件の辞書(`wordlist-medium.txt`)で`trustno1`を発見。No.3は19件の辞書(`wordlist-large.txt`)で`winter2025`を発見する、より長い総当たりに耐える終盤級の課題。
- **練習用ホストはストーリーのホスト(`10.0.2.x`)とは別のIP帯(`10.50.0.x`)・別のパスワードで管理しており(`src/fs/trainingHosts.ts`)、練習で見た値がストーリーのネタバレにならないようにしてある。** `nmap`/`gobuster`/`hydra`の実装自体はストーリーのTERMINALと共通のもの(`src/commands/network.ts`/`misc.ts`/`attack.ts`)を再利用しており、`findHostByIp`(`src/fs/hosts.ts`)がストーリー用・トレーニング用両方のホスト一覧を検索する形で対応している。**この過程で`gobuster`もストーリーの`nmap`/`hydra`同様、対象ホストごとに異なる結果(`HostDef.webPaths`)を返せるよう拡張した**(未対応ホストは従来通りの簡易フォールバック出力のまま)。hydraのNo.2/No.3で使う大きめの辞書(`wordlist-medium.txt`/`wordlist-large.txt`)は`src/fs/trainingRange.ts`に用意している。
- 見つけた答えは、ストーリーの`submit`とは別の**専用コマンド`report <答え>`**(`src/commands/training.ts`)で報告する。コマンド名を意図的に分けているのは、ストーリーの`MissionManager.submit`と状態を共有すると、ストーリー側とトレーニング側のミッションが同時に受注中の場合に不正解メッセージの対象がどちらか曖昧になる(ミッション0のチュートリアルで実際に踏んだ「状況と解説の乖離」と同種の問題)のを避けるため。トレーニングコンソールは`report`が読む挑戦中ドリルの情報(`CommandContext.training`)を含む、ストーリーとは完全に独立したセッション・`MissionManager`インスタンスを毎回新しく生成して使う。
- トレーニングコンソールで使えるコマンドは`help`/`ls`/`cd`/`pwd`/`cat`/`clear`/`nmap`/`gobuster`/`hydra`/`report`のみに絞ってある(`shell/interpreter.ts`の`runLine`に任意のコマンドマップを渡せるようにし、ストーリー側の`ssh`/`sudo`/`submit`等がここに漏れ出さないようにしている)。手打ち/パーツ選択の両方の入力方式、スマホでのキーボード対応もTERMINAL/防御コンソールと同様に対応済み。
- **コンソール起動時のヒント行に「入力欄にセット」ボタンを追加した(2026-07-27)**: 「コマンドの打ち方が分からない」という初心者の詰まりへの対応。押すと`drill.syntax`がそのまま入力欄にセットされる(実行はされず、Enter/実行ボタンを押すのはプレイヤー自身)。ステップ実行式(ミッション0の`Terminal.runOnboardingTutorial`のように1コマンドずつ実際に実行させながら進める形式)への全面改修も検討したが、`ConsoleBase`側に一般化されていない`Terminal`固有の実装であり移設コストが高いため、まずは低コストなこちらで様子を見る方針にした。
  - **コンソール起動時のバナーから概念解説(`explanation`)の再掲を削除した(2026-07-27)**: 従来は詳細画面の「基礎知識」と全く同じ長文をコンソール起動時にもう一度表示しており、初心者が同じ長文を2回読まされる離脱要因になっていた。コンソール側は「今すぐ何をするか」(ドリル名・目的・ヒント)だけに絞り、概念解説は詳細画面(読み物)の役割として一本化した。
- **正解を`report`すると、達成感を出すための演出付きクリア画面(`.training-clear`)が表示される**: グリッチ(RGBずれ)を経て定まる「ACCESS GRANTED」の見出し、上から下へ一閃する走査線(スキャンライン)、対象・発見した答えを示すミニレポート、そして次の段階が解放されたことを知らせる「🔓 UNLOCKED: <ツール> No.X」のパルス表示(その段階がツールの最終段階だった場合は「🏆 <ツール> TRACK COMPLETE」)。単なる「ドリルクリア」の一言で終わらせず、ミッションのような報酬(£)がない分をこの演出で補っている。

## ミッション完了演出(Mission Clear・次ミッション受信ポップ、2026-07-28新設)

「ミッションクリア時に演出が欲しい」「クリア直後に次ミッションのメール受信を知らせてほしい」という実プレイのフィードバックを受け、ミッション完了の共通フックを新設した。

- **完了通知の一元化(`MissionManager.onMissionCompleted`)**: ミッションは`submit()`(TERMINALの`submit`コマンド)・`completeRootEscalation()`(sudo特権昇格)・`markCompleted()`(防御コンソール勝利)の3経路のいずれかで完了するが、いずれの経路も`completed = true`にした直後に共通の完了通知(`notifyCompleted`)を呼ぶよう統一した。`main.ts`はこの1箇所だけを購読すればよい。
- **Mission Clear演出(`src/ui/missionClearOverlay.ts`)**: ミッション完了時に画面中央へラベル+ミッション名がバースト演出付きで現れる。`#app`基準の`position: fixed`オーバーレイのため、MAIL/TERMINAL/防御コンソールいずれの画面でも同じ見た目で出せる。**ラベルは `missionClearLabelFor(mission)` が種別ごとに出し分ける**（トーン調整パス 2026-09-07。アーケード的な「MISSION CLEAR」を各ミッション文脈の業務語へ）: `kind: "defense"` → `CONTAINED`、C スロット(id が `c0N-`)→ `CASE CLOSED`、それ以外 → `REPORT ACCEPTED`。個別に上書きしたい場合は `Mission.clearLabel`。**「閉じる」「メール画面へ」の二択ボタン(2026-07-31新設、ユーザー要望)**: 以前はバースト後3秒で自動的に弾けて消えていたが、クリア直後にそのまま調査を続けたいか届いた新着メールを見に行きたいかはプレイヤーによって異なるため、バーストの余韻(700ms)を挟んだ後はボタン操作を待つ形に変更した。「閉じる」は何もせず今の画面(通常はTERMINAL)に留まり、「メール画面へ」は`showView("mail")`を呼ぶ。専属演出とスキップされるミッション(下記`skipCompletionFx`)ではこのボタンごと出ない。
- **次ミッション受信ポップ(`src/ui/mailToast.ts`)**: Mission Clear演出が消えた直後、そのミッション完了によって新しく解放されたミッション(`requiresMissionId`が一致するもの、flavor mailも含む)のメールを、画面右下に5秒ほどプレビュー表示する。複数同時に解放される場合(例: `defense-tutorial`完了で`log-analysis`と`defense-drill-1`が同時に解放される)も1つのトーストにまとめる。
- **専属演出とのスキップ判定(`Mission.skipCompletionFx`)**: 完了直後に専属の大きな演出が控えているミッション——`k04-the-gambit`(防御戦クリア直後にショック演出)と `final-showdown`(直後にエンディング分岐演出)——は、Mission Clear演出をスキップする(3秒オーバーレイと専属演出が重なって画面が混雑するのを避けるため)。`repeat-offender` は Phase 5 Step 2+3 でショックのトリガーを外したため `skipCompletionFx` も外し、通常どおり Mission Clear 演出が出る(`privilege-escalation` も記憶グリッチ撤去(Phase 3)以降は同様)。旧 `triggersShock`/`triggersBoss2`/`triggersBoss3` フラグは Phase 5 Step 2+3 で撤去した。

## ミッション1のクリア演出

ログ解析ミッション(`submit <IP>`)の結果に応じて、ターミナル・CHAT・BANKが連動する:

- **誤答**: ターミナルに赤字のエラーメッセージが出るのに加え、そのミッションの依頼者チャンネル(Ch1 は `maya`、未移行の Ch2 以降は `# security-team`)に指摘メッセージが届く。
- **正解**: ターミナルに`[ANALYSIS COMPLETE]`の装飾的な成功ログが表示され、CHATに称賛メッセージ、BANKに報酬入金(+£300)が同時に発生する。

## 実装済みコマンド

- 基本操作: `ls`, `cd`, `pwd`, `cat`, `clear`, `echo`, `grep`(`-r`でディレクトリ配下を再帰的にキーワード検索、2026-07-28新設), `help`, `whoami`, `id`, `hostname`
- 偵察: `nmap`, `ping`, `ifconfig`, `ip`, `dig`, `whois`, `curl`, `wget`
- 侵入・攻撃: `ssh`, `exit`, `sudo`, `su`, `hydra`
- Kaliツール(簡易シミュレーション): `ps`, `netstat`, `searchsploit`, `john`, `hashcat`, `sqlmap`, `aircrack-ng`, `tcpdump`, `msfconsole`, `nikto`, `gobuster`
- ミッション: `submit <answer>`, `missions`(受信トレイのゲーティングを反映し、まだ表示されていないミッションは出さない), `mail`(受注中のミッションのメール本文を表示、2026-07-28新設)

**`help`は別ウィンドウのヘルプ・コマンドマニュアル画面(`src/ui/helpView.ts`、2026-07-27新設)を開く**(design memo「ヘルプ・コマンドマニュアル」参照)。全コマンドの名前・usage・説明を一覧表示し、上部の検索欄で名前・説明の部分一致絞り込みができる。存在しないコマンドを打った場合(`command not found`)は、実機のシェルに寄せたエラー文言自体は変えず、`help`を促す一言だけを添える(TRAININGモード等`help`が使えないコンテキストでは出さない)。

**パーツ選択(COMMAND BUILDER)のコマンド一覧にも検索/フィルタを追加(2026-07-27)**: コマンド数が多く目的のコマンドをスクロールして探す手間があったため、一覧の上に検索欄を常設した。

**タイプライター演出(nmap/hydra等のツール実行結果)は画面タップでスキップできる(2026-07-27)**: `TERMINAL`/`TRAINING`のウィンドウ内をタップすると、進行中の演出があれば残りを一括表示して即座に終える。専用のスキップボタンは設けず、既存の「画面タップで入力欄にフォーカスを戻す」操作に相乗りさせている(`ConsoleBase.skipTypewriters`)。

`john` / `hashcat` / `sqlmap` / `aircrack-ng` / `tcpdump` / `msfconsole` はKali Linuxの雰囲気を再現するための簡易フレーバー実装で、詳細な判定ロジックは今後のアップデートで拡張予定。コマンドは `src/commands/` に `Command` オブジェクトを追加し `src/commands/index.ts` の `ALL_COMMANDS` に登録するだけで追加できる。

`nmap`/`ping`/`dig`/`whois`/`wget`/`hydra`/`ps`/`netstat`/`gobuster` は実際のコマンド出力(バナー・タイムスタンプ・統計情報・権限による表示差など)により近づけている。`gobuster`は対象ホストが`HostDef.webPaths`を持っていれば(TRAININGモードの練習用ホスト等)そのホスト固有の探索結果を返し、未定義のホストは従来通りの簡易フォールバック出力になる。`curl`も同様に、対象ホスト+パスの組み合わせが`HostDef.httpPages`に定義されていればその本文を返す(2026-07-28新設、裏バイト②のTier1伏線用。未定義の組み合わせは従来通り`It works!`のフォールバック)。例: `netstat`はroot権限がないとPID/プログラム名列が`-`になり、また**接続中ホストの待ち受けポート(`HostDef.ports`)を反映する**(2026-09-06、M02 OPEN PORT 用。ローカルの kali や未知ホストは従来どおり 22/80 のフォールバック。`nmap`の結果と食い違わないようにするため)、`ps`は`-e`/`aux`等のオプションなしでは自分のシェル関連プロセスしか見えない、`ping`は応答がない宛先には(実機同様)何も表示せず最後に統計だけ出す、など。ゲームの判定に使う出力(ポート番号・IPアドレス・`sudo -l`の内容等)自体は変更していない。

**`category: "tool"`のコマンド(nmap/gobuster/hydra/john/hashcat/sqlmap/aircrack-ng/tcpdump/msfconsole/nikto/searchsploit)は、出力が1文字ずつ流れるタイプライター演出になる**(`src/ui/typewriter.ts`の`typewriteInto`、`Terminal`/`TrainingConsole`が`category`を見てdispatch中だけ有効にする)。`ls`/`cat`のような日常的な基本操作は従来通り瞬時に表示されるため、「ハッキングしている感」を出したいツール実行時だけテンポが変わる形にしてある。

**タイプライター演出は行ごとに直列キューで流れる、上から順の表示に統一(2026-07-28修正)**: 従来は`ctx.print()`が呼ばれるたびに独立したタイプライターが起動していたため、`sleep`を挟まず連続でprintする箇所(nmapの結果テーブル等)で複数行が同時に文字送りされてしまう不具合があった。`ConsoleBase`に直列キュー(`typewriterChain`)を追加し、前の行の文字送りが終わってから次の行を始めるようにした。新しいコマンドの実行開始時(`Terminal`/`TrainingConsole`の`dispatch`冒頭)には`resetTypewriterQueue()`を呼び、前のコマンドの出力(まだアニメーション中の分も含む)を即座に完了させてからキューをリセットする(コマンドの境目で新旧の行が混ざって同時に流れるのを防ぐため)。

**nmap/gobuster/hydraは、単なる「文字が流れる」演出に留めず、実機の挙動そのものに合わせて出力のフェーズ構成を作り直してある**(「なるべくリアルに」というユーザー要望を受けての改訂)。実機の`nmap -v`のように、ポートは発見した瞬間に`Discovered open port`として1つずつその場で報告し(発見順は昇順固定ではなく多少ばらつく)、スキャン完了後に整形済みの結果テーブルを一括表示する、という実際のフェーズ構成に合わせている。`gobuster`は実機同様の設定ヘッダーブロック(`===...===`、`[+] Url:`等)を先に一括表示してから探索を開始し、各行に`[Size: XXXX]`(301はリダイレクト先`[--> ...]`)を添える。`hydra`は総当たりの試行が一定数(5件ごと)進むと、実機と同じ`[STATUS] X.XX tries/min, ...`の進捗報告を挟む。

## 検知ゲージ(2026-07-28新設)

攻撃パート(`nmap`/`hydra`)に「速度 vs 検知回避」のトレードオフを実装した(design memo「検知ゲージの仕様確定」参照)。常時表示のバー・数値は置かず(既定の「常時稼働メーターは不採用」方針を維持)、閾値を超えた時だけ`nmap`/`hydra`の出力に1行の警告・警報が混ざる形にしている。

- **加算対象**: 対象(IP)ごとの累積実行回数`scansByTarget`を持ち、n回目の実行で`baseAmount + (n-1) * escalation`を加算する。`nmap`はbase10/escalation15、`hydra`はブルートフォースとして「うるさい」ためbase15/escalation20。`gobuster`も大量のHTTPリクエストを機械的に送る点でnmapと同種の「機械的な足跡」のため2026-07-28に対象へ追加(base8/escalation12、ポートスキャンほど露骨ではないためnmapよりやや控えめ)。TRAINING(練習ドリル)では一切加算しない。**`scansByTarget`は対象(IP)単位のカウンタで、コマンド種別を区別しない**ため、同じ対象に`nmap`→`gobuster`と続けると2回目の`gobuster`はエスカレーション込みで加算される(「1つの対象を、道具を替えながら何度も触っている」ことそのものを検知対象とする、意図した仕様)。単発の`nmap`→`gobuster`程度(合計30前後)では警告閾値(55)には届かない。
- **段階**: level(0〜100)が55以上で軽い前兆メッセージ、80以上で強い警報、100到達で以後のその種のコマンドが「検知され拒否された」として実行自体を拒否する(閾値に達したその回自体は実行を許可する、猶予つき)。
- **回復**: levelは20秒ごとに15ずつ自然減衰する(`main.ts`のタイマー、`decayDetectionGauge`)。「急ぐと痛い目に遭うが、少し待てば回復する」というトレードオフをこれだけで体現し、専用のゲームオーバー画面・リトライUIは設けていない。`scansByTarget`自体は減衰しない(一度目をつけられた相手には、以後も警戒されやすいまま)。
- 実装は`src/state/gameState.ts`の`registerDetectionEvent`/`decayDetectionGauge`、呼び出し側は`src/commands/network.ts`(`nmap`)と`src/commands/attack.ts`(`hydra`)。旧「上級者フラグ(`quietApproach`)との接続」はPhase 2(2026-09-06)で撤去した(v2では検知の静かさをエンディング判定に直結させない)。

## 舞台設定

ゲームの舞台はイギリス(ロンドン)。実在のハッカー/インフォセック文化のモデルとしてイギリスを採用しており（GCHQ/NCSCなど政府系セキュリティ機関、CTF文化の盛んさ、北欧神話とゆかりの深いブリテン諸島という土地柄が「Loki's Gambit」というタイトルとも相性が良い）、通貨は**ポンド(£)**で統一している（`BankManager`/`BankView`、各ミッションの報酬額）。UIやセリフの言語自体は引き続き日本語（翻訳されたテキストという体裁）。

## 実装済みミッション

0. **初仕事 — 顧客サイトの公開前チェック**(調査・オンボーディング、依頼者 Maya Whitmore、Phase 5 Step 5 unit 2): 駆け出しフリーランス診断士としての最初の依頼。Maya から預かった調査用アカウントで顧客の公開前サーバー`harbourside-web (10.0.2.50)`に接続し、`ls`/`cd`/`cat`で中身を確認、設定ファイルに残った初期設定のままの管理者パスワード（`letmein123`）を`submit`で報告する。ブルートフォース(`hydra`)や特権昇格は不要な、`ssh`/`ls`/`cd`/`cat`の基本操作だけで完結するチュートリアル。「調査だけ・変更操作なし」という Maya の依頼スタンスもここで提示される。完了すると、ゲーム内で初めての Insight Notification(`docs/08` P5、主人公の内的な一言を MAIL/CHAT 新着と同じトーストで一瞬だけ表示)が出る。
   - **完全初心者向けの飛ばせるチュートリアル**: このミッションを初めて開くと、ターミナル上に「初心者向けの説明を表示しますか？ (y/n)」という選択が表示される。プロンプトラベルには通常の`user@host:~$`表示に続けて`(y/n): `を付け、実際のターミナル入力の続きに見えるようにしている。`n`と答える(または他の入力をする)と説明は省略され、通常通りすぐに操作を始められる。`y`(またはyes/はい)と答えると、ターミナル・プロンプトの基本を一通り説明した後、**コマンドを1つずつ、実際に実行させながら**進める(`Terminal.runOnboardingTutorial`/`advanceOnboardingTutorial`)。具体的には ①`ssh`(手打ちモードのまま) → ②`ls`(**「パーツ選択」モードへの切り替えを実際に促す**。手打ちのまま実行すると軽いヒントが出て先に進めない) → ③`cd` → ④`cat` → ⑤`submit` の5ステップで、各ステップの説明は前のステップのコマンドを実際に実行するまで次に進まない。**単にコマンド名が一致しただけでは進めず、実際に成功したことまで確認してから次のステップへ進む**(`OnboardingStep.verify`/既定では実行中に`printError`が呼ばれなかったこと)。例えば①の`ssh`はパスワードを間違えて接続に失敗した場合、そのまま手打ちのターミナルに他のコマンドを打っても解説が先走ることはなく、「まだ接続できていないようです」という軽いヒントを出して同じステップに留まる(`ctx.session.isRemote`で実際の接続成否を判定)。一度提示すると(`Mission.tutorialOffered`)、以後そのミッションを再度開いても表示されない。**このy/nプロンプトもミッション開始直後で何もタップしていない段階のため、他の初回表示と同様に入力欄へは自動フォーカスしない**(`Terminal.readLine`の`focusOnOpen`引数)。
0.5. **旧バックアップサーバーの棚卸し**(調査・コマンドライン操作チュートリアル、2026-07-28新設 / Phase 5 Step 5 unit 2 で依頼者を Maya へ): ミッション1がいきなり「解析」から入るため、その前段としてディレクトリ探索そのものを練習させる回。Maya の同じ顧客からの追加依頼という体裁で番号は振らず「ミッション0.5」として扱う(退職者が残した「謎の古いサーバー」は Maya 自身が前職でさんざん見てきた、という Character Bible 2.4 のフック)。ホスト`harbourside-archive (10.0.2.60)`にSSH接続し、まず`archive/`以下の行き止まりのある深いディレクトリ構造(3台ぶんの古いPCバックアップ)を`pwd`/`ls`/`cd`だけで手作業で探索し、引き継ぎメモ(`handover-notes.txt`)に辿り着いて`cat`で読む。メモには「本当に大事な設定ファイルはサーバー本体側、年度別フォルダが山ほどある中の1つで、重要なものには"HANDOVER"というタグを付けてある」という趣旨のことが書かれており(`/srv/backups`という具体的なパスはここでは明かさない、2026-07-31修正、ユーザー指摘「ヒントが具体的すぎる」への対応)、ここで初めて`grep -r <キーワード> <フォルダ>`(配下を再帰的にキーワード検索する、2026-07-28新設のオプション)の出番になる。見つけた設定ファイルを`cat`で確認し、値(`legacy-admin-2021`)を`submit`で報告する。前半(手作業の迷路)と後半(横断検索)を1ミッション内で対比させることで、「なぜ`grep -r`のようなコマンドが必要なのか」を実感させる構成にしてある。**`handover-notes.txt`は退職した担当者自身の備忘録というテイストで書かれており(2026-07-31修正)、プレイヤーへ直接語りかける「ヒント文」の口調(grepの使い方の説明、「submitすればいい」等)は含めていない。**
1. **不正アクセスの調査**(攻撃+ログ解析): `/var/log/auth.log` を `grep` などで解析し、不正アクセス元IP（`192.168.1.100`）を `submit` で報告する。
- **追加調査: acme-web の公開ポート**(調査、M02 OPEN PORT、`src/missions/chapter1.ts`、2026-09-06 Phase 5 Step 5 unit 1): 依頼者は Maya Whitmore。新規ホスト`acme-web (10.0.2.45)`を`nmap`でスキャンすると `22/ssh`・`80/http` に加えて `3306/mysql` が開いて見える。`ssh user@10.0.2.45`(パスワード`Inventory2026`)で入り、`netstat -tulpn` と設定ファイル(`/etc/mysql/mariadb.conf.d/50-server.cnf` の `bind-address = 0.0.0.0`、`app/config.php` の `DB_HOST = 127.0.0.1`)を突き合わせて、「運用に不要なのにネットワークへ晒されている」サービスのポート番号(`3306`)を`submit`で報告する。デコイは `22`(SSH は運用に必要)/ `80`。「open port != vulnerability」——ポートが開いていること自体ではなく、ローカル専用で足りるサービスを外部インターフェースに出している設定が問題、という切り分けを踏ませる回。
- **所見の整理と報告**(判断、M03 FIRST REPORT、`src/missions/chapter1.ts`): M02 完了時に `reports/incident-draft.md`(ホームディレクトリ)が生成される。M01(不正アクセス)と M02(公開ポート)の所見2件が入っており、`cat` で読んで「いま最優先で対応・封じ込めが必要な」所見の番号(`F-02` = 進行中の不正アクセス)を`submit`で報告する。デコイは `F-01`(設定改善の所見)。外すと Maya が「開いているポートは今この瞬間に悪用されているわけではない」と短く補正する。正解すると Maya の技術的信頼が一段上がる(台詞)。Maya との連絡は CHAT の `maya` チャンネル。
- **公開前チェック: harbourside-admin**(調査、M04 EXPOSED REPOSITORY、`src/missions/chapter2.ts`、2026-09-06 Phase 5 Step 5 unit 3): 依頼者は Maya。Chapter 2 SIDE JOBS の1本目で、本編スパインで `gobuster` / `curl` を主役に使う最初のミッション(SSH は使わず自分の端末から Web だけを調べる)。新規ホスト`harbourside-admin (10.0.2.46)`——Harbourside の管理画面を別の制作会社 Pemberton Digital が作ったもの。`gobuster dir -u http://10.0.2.46 ...` で `/assets`(301)・`/login`(200)・`/.git`(200)・`/backup`(403) を列挙し、`curl http://10.0.2.46/.git/`(ディレクトリ一覧が有効)→ `curl .../.git/config`(実在のリポジトリと確認)→ `curl .../.git/logs/HEAD`(「config.php からパスワードを削除」というコミットが残っている)で中身を確認、公開されてはいけないパス(`/.git`)を`submit`で報告する。デコイは `/login` / `/assets` / `/backup`(いずれも公開されていても実害はない)。教材上の点は「危険なのは今のソースではなく、変更履歴が丸ごと外から読めること(消したはずの認証情報も履歴に残る)」。TRAINING の gobuster No.3(`submit /.git`)の本編版。正解すると Maya が履歴からの復元リスクとパスワードのローテーション依頼を CHAT(`maya`)で返す。
2. **権限設定レビュー: target-server**(M06 PRIVILEGE、`src/missions/chapter2.ts`、依頼者 Maya): 別案件の検証用複製環境で保守アカウントの sudo 設定を見直す依頼。`target-server (10.0.2.15)` に調査用アカウントで接続し、`sudo -l` で `NOPASSWD: /usr/bin/find` を発見、`sudo find . -exec /bin/sh ;`(または `sudo su`)で root を奪取して「設定上 root まで到達できる」ことを検証する(プロンプトが `$` から `#` に変化)。検証環境なので昇格の再現までは実施してよいが、それ以外の設定変更はしない。root 奪取時に報酬 +£500 が入金される(`Mission.reward`。`submit` ではなく `completeRootEscalation` 経路で完了)。旧「差出人不明 / handler@shadow-net.onion」依頼を Maya / ARGUS の正規案件へ再構成したもの(Maya 本編と Gareth の任意枝を混線させないため)。
3. **訓練: インシデントレスポンス**(防御): メールから受諾すると通常のTERMINALではなく専用の**防御コンソール**が起動する、防御パートのプロトタイプ。詳細は下記「防御パート」を参照。
- **インシデントレスポンス入門編**(防御・コマンドライン操作チュートリアル、`defense-tutorial`、2026-07-28新設): 「訓練: インシデントレスポンス」(時間制限あり・実戦形式)の前段として、時間制限なしでじっくり練習できる回。ps/ss/crontab -lのそれぞれを初めて実行した時、`kill`/`block`/`remove`のそれぞれを初めて実行した時に「そのコマンドが何を分析して/何を実行するものか」の解説が1回ずつ表示される(`DefenseCommand.tutorialNote`)。無害な対象を誤ってkill/block/removeしても対応失敗にはならない(`DefenseScenario.untimed`)。**「どの調査コマンドで見つけた結果を、どの対応コマンドで処理するのか」という対応関係(2026-07-28追加、実プレイのフィードバック)**: `Mission.briefing`に「ps(プロセス調査)→kill(強制終了) / ss(通信調査)→block(通信遮断) / crontab -l(永続化調査)→remove(設定除去)」の対応関係を1ステップとしてまとめ、MissionNav(手順ナビゲーション小窓)に常時表示させている。加えて各`tutorialNote`にも「→ ◯◯で対応する」という一文を添え、コマンドを打った瞬間にも対応関係が分かるようにした。詳細は下記「防御パート」参照。
- **追加調査: target-serverの置き土産**(攻撃+ログ解析、2026-07-28新設): ミッション2で奪取したtarget-serverに再度SSH接続し(`user@10.0.2.15`、パスワードは前回と同じ)、`/var/log/cron.log`を確認する。`logrotate`/`backup.sh`/`apt-get update`という正規のメンテナンス処理に紛れた、2分おきに実行される不審な定期実行(`/tmp/.cache/.update.sh`)を`submit`で報告する。単一ログの直読みで解ける難易度(T1〜T3相当の難易度カーブ、design memo「ログ解析ミッションの設計原則」参照)。
- **調査依頼: dropzone**(攻撃+ログ解析、M09 SHADOW CONTACT / C01 NADIA、`src/missions/chapter3.ts`、2026-09-06 Phase 5 Step 5 unit 5): 依頼者は **Nadia Clarke**(Shadow Net の information broker / fixer、`docs/14_Character_Bible/05_Nadia_Clarke.md`)。旧「差出人不明 / handler@shadow-net.onion」を書き直した。ホスト`dropzone (10.0.2.88)`を`nmap`/`hydra`(`-l ops -P /usr/share/wordlists/rockyou-mini.txt ssh://10.0.2.88`、パスワードは`dragon2024`)で攻略し、`/var/log/auth.log`から他の利用者(内部IP`172.16.4.9`からの定常アクセス)と毛色の違うログイン記録(外部IP`45.77.12.30`から深夜にログインした`l0ki_ghost`)を`submit`で報告する。攻略手順・報酬額(£450)・`45.77.12.30`と Boss2 の紐付けは書き直し前と同じ。この時点の Nadia は「ロキと繋がる人物がいるらしい」という噂を追う仲介業者で、ロキ本人を知っている素振りは見せない(それは K02 以降)。クリア時、専用チャットチャンネル`nadia`(`ChatManager`)に Nadia からの一通が届く——依頼完了の確認に続けて「じゃあ、dropzone の `/var/backups` は見なかったんだ。いい、忘れて。」と結論の形で置いて引く(`docs/14` 5.11「Nadia 型の誘惑」を1通に圧縮)。`/var/backups`(`src/fs/dropzone.ts`)には `l0ki_ghost` が前月にも別IP`185.220.101.47`から出入りしていた痕跡と、運用者がそれを承知で放置しているメモがある——見るかはプレイヤー任せで、フラグにも Evidence Observation にも繋がっていない(Ch3 に Successor Trace / Hidden の観測点は無し。`docs/15` T3)。
4. **消えた痕跡**(攻撃+ログ解析): ミッション1の侵入者(`192.168.1.100`)と同一の手口(対象パス・User-Agentの一致)を使うIPを `/var/log/access.log` から特定し、`submit` で報告する。単一ログの一発`grep`では終わらせず、複数のアクセス記録を横断してオトリ(無関係な別IP)を排除する構成にしてある。社内セキュリティチームの依頼文中で初めて「ロキ」の名がプレイヤー(社内側)にも明示され、両陣営(社内セキュリティ/shadow-net)がロキを追わせようとする構図が揃う。v2 では K01 CLEAN TRACE に相当する(Phase 5 Step 2+3)。**ショック演出のトリガーはこのミッションから外れ、K04 THE GAMBIT の防御戦クリアへ移った**(詳細は下記「ショック演出とボス戦」参照)。
- **インシデント対応: 監視サーバーへの侵入**(防御、M08 INCIDENT RESPONSE、`src/missions/chapter3.ts`、2026-09-06 Phase 5 Step 5 unit 4): 依頼者は社内セキュリティチーム(K01 の直後、同じ発信元)。「消えた痕跡」で「ロキ」を追った数日後に社内の監視サーバーが侵入される=反撃、という筋(ロキと断定はしない。断定は K02 LOKI)。`kind: "defense"` で防御コンソールが起動し、シナリオは Boss2「なりすまし」(`createBoss2StoryScenario`、コンソール上のタイトルは「反撃 — なりすましの罠」)。悪性側が正規プロセスに偽装(`systemd-resolveu` = `systemd-resolved` のタイポスクワット)し、無害な `[kworker/1:3]` が怪しく見える逆転構成。`ps`/`ss`/`crontab -l` で調査し `kill`/`block`/`remove` で対応、C2 接続元 `45.77.12.30` は Nadia の依頼 M09 で見つかる `l0ki_ghost` と同一IP。クリアで報酬 £600 と社内セキュリティチームからの CHAT(`security-team`)が届く。防御コンソールの勝利ログにも `[BANK] 報酬 +£600` が出る。
- **関連事案の照合: 「ロキ」**(ログ解析、K02 LOKI、`src/missions/chapter3.ts`、2026-09-06 Phase 5 Step 5 unit 6): 依頼者は社内セキュリティチーム(K01 → M08 → K02 の一本線)。新規ホスト `corpsec-intel (10.0.2.20)`(corpsec の脅威インテリジェンス内部アーカイブ、`src/fs/corpsecIntel.ts`)に `ssh analyst@10.0.2.20`(認証情報は依頼メール本文)で入り、`/srv/intel/loki/` の `INC-*.md` 5件を `cat` / `grep -r` で読み比べる。**手口(侵入経路)は事案ごとに違うが**、3件(INC-2023-114 / INC-2024-201 / INC-2025-077)は現場に残されたメモの署名 `l0k1` と「正規の手続きでは間に合わない」「戻せる状態にした」という主張の立て方が2年以上一貫している = 単発の攻撃者ではなく年単位で活動する同一人物。`submit l0k1` で報告する(残り2件 INC-2024-198 = `nullbyte` / INC-2023-140 = `m1mir` は corpsec が当初まとめて起票したあと別人と整理した囮)。誤って `l0ki_ghost`(dropzone の現行ハンドル)を出すと「古い3件の署名は `l0k1`」と促し、ハンドルが `l0k1` → `l0ki_ghost` と変遷した同一人物であることを教える。クリア時、依頼者(`security-team`)と **Nadia(`nadia`)** の2チャンネルへ CHAT が届く(`MissionSubmitConfig.successChatExtra` 新設)。Nadia の一通は corpsec 内部 report(INC-2024-201)が伏字にしている2行に触れて、すぐ引く——**Nadia=Loki 疑惑の最初の種**(`docs/14` 5.16「Nadia が知るはずのない細部を知る」。断定も自己言及もしない)。`submit` の解答 `l0k1` は Successor 必須 Trace(Fingerprint / Infrastructure / Timing Pattern、`docs/05`)のどれでもなく、身元の連続性だけを示す(トレース要素は Ch4〜7)。
- **検体の系統特定: 「ロキ」との接点**(ログ解析、M10 MALWARE TRACE、`src/missions/chapter4.ts`、2026-09-07 Phase 5 Step 5 unit 7): Chapter 4 HUNTER の先頭。依頼者は社内セキュリティチーム(K01 → M08 → K02 → M10 の一本線)。新規ホスト `corpsec-lab (10.0.2.21)`(corpsec のマルウェア解析サンドボックス、`src/fs/corpsecLab.ts`)に `ssh analyst@10.0.2.21`(認証情報は依頼メール本文)で入り、`/srv/samples/INC-2026-014/` の検体・抽出物・所見(`report.txt`)を `cat` / `grep` で確認する。所見の突き合わせ節を読むと、C2 プロトコル・インポート表・文字列が `hollowrun` 系ローダー(corpsec が「ロキ」として追う系統)と一致し、候補の `emberjack` / `nullforge` は「不一致」と結論されている。`submit hollowrun` で報告する(デコイ `emberjack` / `nullforge` は所見で外している候補)。報酬 £400、クリア時に `security-team` へ CHAT。
  - **Successor 必須 Trace の観測点を初めて置いた回**(`docs/05` の4要素のうち Fingerprint、`docs/15` T3)。同じ `report.txt`(submit のために必ず読む On-path)の「特記(後始末の癖)」節に、この攻撃者が終了処理で消去済みログ枠へ固定文字列 `keep-reversible` を書き込む癖があり、それが2023年以降の複数事案と共通している、と書かれている。ここを読むと Insight が一度出る(**観測**)が、それだけでは記録されない。プレイヤーが自分で `trace keep-reversible` と入力して初めて `GameState.successorTrace.fingerprint` が立つ(**記録**)。briefing は `trace` に触れない——目的(submit)の外側で、気づいたプレイヤーだけが控える自律行動(`docs/09`)。
  - **`trace <特徴>` コマンド**(`src/commands/trace.ts`、`src/state/successorTrace.ts`): コマンドビルダー上「ツール」カテゴリ。観測済みだが未記録の手がかりを候補に出しつつ自由入力もできる。観測前に打つと「まだ実際に見ていない」と拒否、記録済みなら「すでに控えてある」と返す。観測は `ctx.printContent`(ファイル内容の各行)経由でのみ成立し、`echo` などで同じ文字列を出しても偽造できない。この「観測 → `trace` で記録」の2段階は M11(Infrastructure、unit 9 実装済み。`static-second-hop`、`corpsec-netint` の `relay-path.md`)/ K03(Timing Pattern、unit 10 実装済み。`phase-locked`、`met-timeline` の `alignment.md`)でも同じ形を使う。
- **事案要約の照合: 筋の違う1件**(調査、C02 OWEN SHAW、`src/missions/chapter4.ts`、2026-09-07 Phase 5 Step 5 unit 8): **Owen Shaw(ロンドン警視庁サイバー犯罪捜査班、`docs/14_Character_Bible/04_Detective_Owen_Shaw.md`)の初登場**。C スロットは C01(`shadow-contact`)と同じく会話を小さな実調査に畳んで前提ノードにしている。接点は corpsec 経由(M10 の解析報告が Met に上がり、報告書に主人公の名前がある)。新規ホスト `met-case-share (10.0.3.10)`(Met の外部協力者向け読み取り専用共有、`src/fs/metCaseShare.ts`、corpsec と別系統であることを 10.0.3.x で示す)に `ssh guest@10.0.3.10` で入り、`/srv/cases/OP-*.md` 4件を読み比べる。Owen の観点は「どうやって入ったか」ではなく「入ったあと何をしたか」——3件(OP-HERON / OP-LAPWING / OP-KESTREL)は持ち出しが説明責任に関わる文書に限定・原状回復あり・短い声明を残置で一致し、1件(OP-MAGPIE)だけ全件持ち出し→闇市場流通・ログ破壊・声明なし・動機は金銭。`submit OP-MAGPIE` で報告する(K02 が「共通する3件を探す」なら C02 は「浮く1件を探す」反転)。**報酬なし**(`reward: 0`。Owen は協力者を買収しない、`docs/14` 4.9。`mission.ts` は `reward > 0` のときだけ BANK 行を出す)。クリア時、新設の `owen` CHAT チャンネルに Owen から一通——自班と同じ結論だと認めつつ「確認したいことはいくつか残ってる」と一言だけ残す(K03「そのやり方を、どこで覚えた?」への布石。C02 では明言しない)。Nadia / dropzone の件には触れない(それは K03 / C04 の材料)。Successor Trace / Hidden の観測点は C02 には無し(`docs/15` T3: Infrastructure → M11、Timing Pattern → K03 以降)。
- **通信経路の再構成: 出口の先にあるもの**(調査、M11 CAT AND MOUSE、`src/missions/chapter4.ts`、2026-09-07 Phase 5 Step 5 unit 9): 依頼者は社内セキュリティチーム(K01 → M08 → K02 → M10 → M11 の一本線)。新規ホスト `corpsec-netint (10.0.2.22)`(corpsec のネットワークインテリジェンス基盤、`src/fs/corpsecNetint.ts`)に `ssh analyst@10.0.2.22`(認証情報は依頼メール本文)で入り、`/srv/netint/loki/` の受動観測データ(`beacon-endpoints.md` / `relay-path.md`)を `cat` / `grep` で読み比べる。M10 で系統を特定した検体の C2 の出口 IP は4つの観測窓ごとにほぼ総入れ替えされているが、`relay-path.md` の経路再構成を読むと、最後から2番目のホップだけが4窓すべてで不変(同一の自己署名証明書)で、corpsec はこの中継点を台帳名 `greyferry` として追跡している。`submit greyferry` で報告する。デコイは観測窓ごとの出口 IP(`91.219.28.14` / `103.26.128.55` / `146.70.99.18`。IP 形式の submit はすべて「それは出口だ」と補正)——「出口 IP だけでは物理的位置に届かない」(`docs/05` Infrastructure)を体感させる。報酬 £400、クリア時に `security-team` へ CHAT。W-01 の出口 `45.77.12.30` は M08 INCIDENT RESPONSE で遮断した C2 接続元の再利用(出口はいくらでも使い捨てられる、の実例)。
  - **Successor 必須 Trace の2つ目(Infrastructure)の観測点**(`docs/05` の4要素、`docs/15` T3)。同じ `relay-path.md`(submit のために必ず読む On-path)の「特記(経路の癖)」節に、出口インフラを組み直しても最後から2番目のホップだけは2023年以降の複数回の経路再構成を跨いで使い回されている、と書かれており、corpsec がそれを `static-second-hop` として台帳化している。ここを読むと Insight が一度出る(**観測**、「出口は毎回入れ替わってる。なのに、その一つ手前がずっと動いてない。」)が、それだけでは記録されない。プレイヤーが `trace static-second-hop` と入力して初めて `GameState.successorTrace.infrastructure` が立つ(**記録**)。unit 7(Fingerprint)と同じ「観測 → `trace` で記録」の2段階。submit 解答 `greyferry` と Trace トークン `static-second-hop` は別物。briefing は `trace` に触れない。
- **時系列相関: 崩れないパターン**(調査、K03 OLD HABITS、`src/missions/chapter4.ts`、2026-09-07 Phase 5 Step 5 unit 10): 依頼者は **Owen Shaw**(C02 の「また連絡する」を回収)。新規ホスト `met-timeline (10.0.3.11)`(Met の時系列相関ワークスペース、`src/fs/metTimeline.ts`)に `ssh guest@10.0.3.11` で入り、`/srv/timeline/loki/` の `sessions.csv`(事案別のセッション開始時刻)と `relay-firstseen.md`(中継チェーンの passive DNS 初出時刻)を読む。壁時計(UTC)で見るとセッション時刻は事案ごとにバラバラ(出口の国が毎回違う)だが、`alignment.md` の作業メモに従い「その事案の中継チェーンが初出した時刻」からの経過へ正規化すると、4事案すべてで最初の接触が +71h、以降 24h 間隔 40 分幅に一致する = ツールが provisioning を起点に生む固定スケジュール。Met はこのパターンを追跡符牒 `nightjar` と呼ぶ。`submit nightjar` で報告する。デコイは Met が棄却した仮説 `kingfisher`(活動が UTC 03〜04 時台に集中)/ `redwing`(事案間の間隔が一定)。`HH:MM` 形式の submit(sessions.csv の生の時刻)はすべて「壁時計の時刻だ、正規化し直せ」と補正する。**報酬なし**(`reward: 0`。Owen は協力者を買収しない、`docs/14` 4.9。C02 と同じ)。クリア時、`owen` CHAT に Owen から一通——分析が正しいことを認めた上で `docs/14` 4.6 の K03「そのやり方を、どこで覚えた?」を一度だけ(断定・立件はしない。疑いと証拠を分ける)。
  - **Successor 必須 Trace の3つ目(Timing / Routing Pattern)の観測点**(`docs/05` / `docs/15` T3)。同じ `alignment.md`(On-path)の「特記(癖)」節に、この位相固定が2023年以降の複数回の中継組み替えを跨いでも変わっていない、と書かれており、Met が `phase-locked` として符牒化している。`cat` すると Insight(**観測**、「壁の時計じゃない。回線を替えた——その瞬間から数えると、いつも同じ間隔だ。」)が出るが、`trace phase-locked` を入力するまで `GameState.successorTrace.timingPattern` は立たない(**記録**)。submit 解答 `nightjar` と Trace トークン `phase-locked` は別物。残るは Final Live Trace(`liveTraceResolved`)のみ = AEGIS Final の TRACE 帰結。
- **インシデント対応: 消しても戻る根**(防御、M12 DEFENSE、`src/missions/chapter5.ts`、2026-09-07 Phase 5 Step 5 unit 11): Chapter 5 GAMBIT の開幕。依頼者は社内セキュリティチーム(K01 → M08 → K02 → M10 → M11 → K03 → M12 の institutional な一本線)。M08 と同じ形で、`kind: "defense"` の防御コンソールが起動し、シナリオは Boss3「幾重の永続化」(`createBoss3StoryScenario`、コンソール上のタイトル「反撃 — 幾重の根」)。cron 直登録・SSH 許可鍵・systemd ユニットの三経路に永続化が多層に仕込まれ、1つ除去しても別経路からプロセスが蘇る。`ps`/`ss`/`crontab -l` で調査し `kill`/`block`/`remove` で三経路とも根絶する。クリアで報酬 £750 と `security-team` からの CHAT が届く(勝利ログにも `[BANK] 報酬 +£750`)。メール本文は「こちらの構成を知り尽くした置き方」で K04 THE GAMBIT へ向けて緊張を上げるが、「罠だ」「時間が飛ぶ」までは書かない。差し替えたのは M08 と同じくナラティブ包装 + `reward` + `completionChat` のみ(防御シナリオは Step 2+3 で配線済み)。Successor Trace / Hidden の観測点は無し(Trace 3要素は M10 / M11 / K03 で配置済み)。
- **統合評価: 3つの指標をひとつに**(調査、M13 CORRELATION、`src/missions/chapter5.ts`、2026-09-07 Phase 5 Step 5 unit 12): 依頼者は社内セキュリティチーム。新規ホスト `corpsec-fusion (10.0.2.23)`(corpsec の fusion cell = 複数の照合結果を1つの脅威プロファイルへ統合する作業場、`src/fs/corpsecFusion.ts`)に `ssh analyst@10.0.2.23` で入り、`/srv/fusion/loki/` の `matrix.md`(事案 × 指標の相関マトリクス)と `assessment.md`(corpsec の統合評価)を読む。これまで別々に報告された3指標(後始末マーカー / 中継の不変点 / 活動の位相)を事案横断で並べると、関連4事案で3指標がすべて揃い、無関係なクライムウェア2件では皆無 → 単一行為者。`assessment.md` の3仮説(H1=単一行為者 `TA-0019` / H2=複数の別プロファイル `TA-0022` / H3=模倣犯 `TA-0023`)からマトリクスが支持する H1 を選び、`submit TA-0019` で報告する(大文字のまま。`ta-0019` は「大文字のまま」と near-miss 補正)。報酬 £500、`security-team` へ CHAT。
  - **`successorTrace` state には gate しない**(`docs/09` knowledge ≠ selection。`trace` を一度も打っていない Normal プレイヤーも matrix を読んで完了できる)。指標は corpsec の「記述」で書き、Trace マーカー文字列(`keep-reversible` / `static-second-hop` / `phase-locked`)は VFS に一切出さない(`cat` で `observeTrace` を誤発火させないため)。
  - **K04 THE GAMBIT の餌**: これは「ロキが作らせたがっている profile を作る」行為。`assessment.md` に「次に狙われるなら相互運用基盤」という前向きの一文と、「3指標は同一の外部協力者から別々に報告された」という出典の一文を各1回だけ置く(K04 が主人公を狙う理由の種)。どちらも submit させず、メール / banner / completionChat では触れない(`docs/12`「伏線は一回で意味を確定させない」)。
- **インシデント対応: 来ると言っていたもの**(防御=ショックボス、K04 THE GAMBIT、`src/missions/chapter5.ts`、2026-09-07 Phase 5 Step 5 unit 13): 依頼者は社内セキュリティチーム。M13 CORRELATION が「次に狙われるとしたら組織をまたいで繋がっている先」と結論した、その相互運用基盤への侵入検知。`kind: "defense"` で防御コンソールが起動し、シナリオは `createShockBossScenario`(= 訓練ボス1と同一機構、コンソール上のタイトルを「予告された侵入」に差し替え。旧「何者かによる侵入 — 初撃」はボス戦が `repeat-offender` の初接触だった頃の名残で、M13 の結論を受けた4件目の事案には合わないため改題)。`ps`/`ss`/`crontab -l` → `kill`/`block`/`remove` で単一プロセス・単一接続・単一 cron を封じ込める。**メール本文の「規模」は corpsec の懸念として書き(「まだ読めていない」「大きい可能性はある」)、コンソールの実際の規模は説明しない**。プレイヤーに見える文言(メール / briefing / タイトル)に「罠」「跳躍」「時間が飛(ぶ)」は出さない(`docs/12`。時間跳躍そのものを予告しない)。K04 は `reward` / `completionChat` を持たず、`skipCompletionFx: true`(クリア直後にショック演出が入るため)。差し替えたのはナラティブ包装(依頼メール / briefing / タイトル)のみで、`main.ts` の防御 `onFinish` の `isTheGambit` 分岐(ショック演出 → `assistanceMode` = independent → CONTROL セッションログ出現 → MAIL へ戻す)は Step 2+3 で配線済み。この差し替えで防御系の仮ミッションはすべて本実装へ移り、`placeholderMissions.ts` の `terminalPlaceholder` / `defensePlaceholder` 生成関数は撤去した(全スロットが本実装へ移行し `PLACEHOLDER_MISSIONS` は空)。

- **Web インシデント調査: 顧客サイトの不正ファイル**(調査、M14 WEB INCIDENT、`src/missions/chapter6.ts`、Chapter 6 INDEPENDENT の開幕): 依頼者は Maya。K04 の後、`assistanceMode` は independent(コマンドビルダー固定)で、Loki の存在感を一度薄めて普通の仕事を淡々とこなす期間。時間跳躍・ショックには一切触れない日常業務トーン(Maya は K04 のことを知らない)。新規ホスト `argus-webhost (10.0.2.47)`——Maya の顧客の小さな公開サイト(nginx + PHP-FPM)。`ssh webadmin@10.0.2.47`(認証情報は依頼メール本文)で入り、`/var/log/nginx/access.log` と `/var/www/html/uploads/` を `cd`/`ls`/`cat`/`grep` で確認する。`uploads/` に置かれた不正な PHP ファイル `thumb.php`(難読化 Web シェル、`eval($_POST[...])`。外部 IP `203.0.113.42` が投稿口経由で設置し、以後およそ 30 時間、単一 IP・スクリプト UA で POST を反復)を特定して `submit thumb.php`。デコイは `profile_9f3c.png`(正規の利用者が1度アップロード → 数回 GET のみ)と `avatar-upload.php`(認証も拡張子チェックもない、悪用された「投稿口」= 入口であって設置物ではない。締め直しは Maya)。K01/M01 と同じ「悪性と無関係の弁別」型で、弁別の手がかりは access.log のアクセスパターン(誰が・何回・どの時間帯に・どの手段で)。報酬 £350。誤答時の system 文は採点調(`不正解:`/`惜しい:`)を使わず「報告値を確認できない。〜を確認する。」の形。**independent モード制約**: `submit` ビルダーは画面に出た値(`discoveredAnswers`)しか候補に出せないため、解答トークン(`thumb.php` / `avatar-upload.php` / `profile_9f3c.png`)はすべて `access.log` 本文と `ls` 出力に literal で現れるよう設計してある。Successor 必須 Trace / Hidden の観測点は置かない(Ch6 は時間跳躍の再解釈に関与しない。`docs/15` §5)。

- **権限昇格レビュー: SUID の攻撃面**(調査、M15 PRIVILEGE II、`src/missions/chapter6.ts`): 依頼者は Maya。M06 PRIVILEGE(`sudo -l` の過剰な NOPASSWD)の "II" で、今度は **SUID** = 別の権限昇格プリミティブ。新規ホスト `argus-hardening (10.0.2.48)`——顧客が外部監査に向けて立て直したハードニング済みビルド。`ssh webadmin@10.0.2.48` で入り、`/opt/ops/suid-inventory.md`(SUID/SGID の棚卸し。各エントリの「由来」「引数の扱い」つき)を `cat`/`grep` で読む。OS 標準の SUID(`/usr/bin/passwd` / `su` / `sudo` / `chsh` / D-Bus ヘルパ)は通常機能に必要でシェルには化けない。前の運用担当が「便利ツール」として足した `/usr/local/bin/logwrap` だけが、SUID root + 出力先をユーザー引数で受け取り + 書き込み可能な `/var/log/app/` を `tar` の `*` 展開、の三点が揃っており、`tar` のオプション注入(`--checkpoint-action` 系)で root コマンドが実行できる。これを `submit /usr/local/bin/logwrap`。デコイは `/usr/bin/passwd`(OS 標準)と `/usr/local/bin/dbdump`(SGID `dba` = root ではない、引数固定、実行後に権限を落とす)。「SUID root 全部が問題ではなく、シェル取得/任意書き込み/引数素通しがあるものだけ」を踏ませる。このゲームには `find` / `ls -l` が無いため、棚卸しドキュメントを「`find` の結果 + 各エントリの由来」として読ませる(M10/M11/M13 の cat-doc-submit パターン)。攻撃手順の語(`--checkpoint-action` 等)は NPC ドキュメントには書かず、成功時の banner でだけ説明する(`docs/16`)。報酬 £400。誤答文は採点調を使わない。Successor 必須 Trace / Hidden の観測点は置かない。

- **フォレンジック: 認証ログの真正性確認**(調査、M16 FORENSICS、`src/missions/chapter6.ts`): 依頼者は Maya。M14 の続きで、侵入者の行動時系列を作る過程で認証ログの一部が抜けていることに気づく。侵入者は webshell 経由で `webadmin` のログイン鍵を増やしてそのまま SSH ログインしており、その 1 時間(27/Jul 03:00-04:00)ぶんの `auth.log` セグメントだけが集約前に差し替えられている。新規ホスト `argus-logstore (10.0.2.49)`——Maya が顧客ログを長期保管している集約サーバ(読み取り専用)。`ssh webadmin@10.0.2.49` で入り、`/srv/logs/argus-webhost/` の `integrity-manifest.md`(1 時間ごとのセグメントの記録行数 / sha256 / 検証結果 / ハッシュ鎖の連結状態)、`forensics-notes.md`(解析メモ)、`wtmp.txt`(`last` 出力)を `cat`/`grep` で読む。検証 FAIL(記録 47 行に対し実体 0 行 = 03 時台がまるごと削除)かつ そこから以降ハッシュ鎖が非連結のセグメント `auth.log-2026072703` を `submit`。決め手は `wtmp.txt`——消された SSH セッション(`webadmin pts/1 203.0.113.42 03:25-04:58`)がバイナリ側には残っている(フラットファイルだけが改ざんされた)。デコイは `access.log-2026072703`(同時間帯の access.log。webshell の POST を記録した側で行数・sha256 一致、鎖も linked)と `auth.log-2026072621`(前日夜、無関係な総当たり `45.9.148.30` を記録しただけ。Failed password が並ぶが行数・sha256 一致)。「検証 FAIL + 鎖断絶」と「一見あやしいが整合」を弁別させる(M15 の dbdump と同型)。`find` / `ls -l` が無いため完全性台帳と解析メモを読ませる cat-doc-submit パターン。攻撃手順の語(`authorized_keys` への鍵追加)は NPC ドキュメントには書かず banner でだけ説明する。報酬 £450。誤答文は採点調を使わない。Successor 必須 Trace / Hidden の観測点は置かない。

- **事後要約の照合: 動機の読めない1件**(調査、C03 AFTERMATH、`src/missions/chapter6.ts`): 依頼者は **Owen Shaw**。C02 の反転。C02 は「筋の通った3件に金銭目的の1件が混じる」= 悪目立ちする1件を選ぶ。C03 は「4件とも動機が読める侵入だが、1件だけ全域の権限を得たのに持ち出しも破壊も実効的な再訪もなく、目的が読めない」= その1件を選ぶ。新規ホスト `met-aftermath (10.0.3.12)`——Owen の Met 事後要約共有ボリューム(C02 の `met-case-share` とは別ホスト。`met-case-share` に C02 の解答 `OP-MAGPIE` が載っているため、ホスト全ツリーを走査する contract テストを再利用ホストでは通せない)。`ssh guest@10.0.3.12` で入り、`/srv/aftermath/OP-*.md` 4件を「侵入後の行動」(持ち出し / 永続化 / 改変)で読み比べる。`submit OP-DUNLIN`(K04 の防御戦で対処した侵入の匿名化版——管理者相当の権限取得後に機微データへ触れず列挙のみ、cron 1件は対応側が同セッションで除去、C2 再接続なし。手順は踏まれているがどれも最後までやっていない)。デコイは `OP-GODWIT`(闇市場向け一括持ち出し=金銭)/ `OP-CURLEW`(検知回避の休眠型永続化=長期アクセス確保)/ `OP-REDSHANK`(ログ破壊+ポータル改ざん=妨害と誇示)。**報酬なし**(`reward: 0`。Owen は協力者を買収しない、`docs/14` 4.9)。クリア時、`owen` CHAT で Owen が「4件のうち1件は主人公が対応した件」と明かし、匿名化した上で承知で混ぜた・他と同じ目で読むかを見ていた、と告げる(`docs/14` 4.6 = 正当な仕事も証拠として評価)。C04(Ch7 の限定協力)への布石は「頼む」ではなく「一緒に見る」。事後要約は行為ベースのみ(actor 名・プロファイル名・「ロキ」は書かない)。Successor Trace / Hidden の観測点は置かない。時間跳躍・ショック・P960 に触れない。Mission Clear オーバーレイのラベルは C スロットなので `CASE CLOSED`。

- **合同レビュー: 追う先を1本に絞る**(調査、C04 TEMPORARY ALLIANCE、`src/missions/chapter7.ts`、**Chapter 7 CHECKMATE 開幕**): 依頼者は **Owen Shaw**。`final-showdown`(AEGIS 防衛)直前の最後の Owen ビートで、「限定協力」を場として具体化する。Ch6 の「Loki は存在感を薄める」制約は解け、Nadia = Loki の疑惑が最大化するフェーズ(ただし否定も証明もしない、`docs/03` Ch7)。新規ホスト `met-jointreview (10.0.3.13)`——Owen と主人公の合同レビュー用(読み取り専用)。`ssh guest@10.0.3.13` で入り、`/srv/review/LEAD-*.md` 4件を読み比べる。判断軸は「裏付けの強さ」ではなく「作戦開始までの時間で結果が出るか」。`submit LEAD-RELAY`(以前の調査で特定した不変の中継インフラが現用 + 合法傍受の手続きが係属中 → 作戦中に攻撃がこの経路を通れば実トラフィックを取得できる)。デコイは `LEAD-HANDLE`(ハンドル改称履歴。前段がすべて非協力の防弾ホスティングで行き止まり)/ `LEAD-BROKER`(**Nadia Clarke**。活動タイミングの重なり・Loki が動いた夜だけ遅い応答・知り得ないはずの細部・似た言い回し——`docs/14` 5.16 の状況証拠を並べるが、IP 一致なし・同時ログインの記録なし・開示手続きに乗る物証なし。本人に当てても「長いから」で終わる)/ `LEAD-MARKET`(照合の結果、無関係の転売者と判明)。**Nadia 疑惑は最大化するが、プレイヤー自身が「期間内には動けない」と判断して脇へ置く形にする**——疑惑は解消されない(`docs/03` Ch7「Normal では未解決」)。Nadia = Loki を証明する物証も、Nadia ≠ Loki の alibi も置かない(`docs/14` 5.16)。**報酬なし**(`reward: 0`。Owen は買収されない、`docs/14` 4.9)。クリア時、`owen` CHAT で Owen が LEAD-RELAY の判断を共有 → Nadia の件は「状況証拠だけ、当てても『長いから』で終わる、疑わしいのと有罪は違う、動けない」(`docs/14` 5.16 / 4.6 / 4.8)→ 作戦は「次は一緒。こちらの手は見せる。そちらも見せてくれ」で締める。時間跳躍・ショック・P960 はプレイヤー可視面に出さない。Successor Trace / Hidden の観測点は置かない。Mission Clear のラベルは C スロットなので `CASE CLOSED`。

`target-server` へのSSHパスワードは `hydra -l user -P /usr/share/wordlists/rockyou-mini.txt ssh://10.0.2.15` で発見できる（ローカルの `/usr/share/wordlists/rockyou-mini.txt` に含まれる）。`harbourside-web` へのSSHパスワードはハッキングの必要はなく、ミッション0の依頼メール本文に直接記載されている(Maya が顧客から預かった調査用アカウント、という設定のため)。`acme-web` (M02) も同様で、Maya から預かった調査用アカウントとして依頼メール本文に記載されている(「調査だけ・変更操作なし」の依頼なので `hydra` は使わない。Maya 名義の依頼は認証情報つき、`hydra` は Nadia / Gareth 側で使う、という住み分け)。`harbourside-admin` (M04) は SSH 認証情報を渡していない——Web だけを外から調べる依頼なので `gobuster` と `curl` で完結する。`dropzone`へのSSHパスワードも同じワードリストから`hydra`で発見できる。`corpsec-intel` (K02) は corpsec 発行の調査用アカウントで、認証情報が依頼メール本文に書かれている(`target-server` 系と同じ扱い。`hydra` は使わない)。`corpsec-lab` (M10) も同じく corpsec 発行の解析用アカウントで、認証情報は依頼メール本文に記載(`hydra` は使わない)。`corpsec-netint` (M11) / `met-case-share` (C02) / `met-timeline` (K03) / `argus-webhost` (M14) / `argus-hardening` (M15) / `argus-logstore` (M16) / `met-aftermath` (C03) / `met-jointreview` (C04) / `partner-gw` (G_KEY) も同様に依頼メール本文に認証情報を記載(いずれも `hydra` は使わない。`argus-*` は ARGUS 発行、`met-aftermath` / `met-jointreview` は Owen 発行の Met 共有アカウント、`partner-gw` は Gareth(Vane)発行の監査用アカウント)。

`gobuster` と `curl` はパーツ選択モードに対応済み(2026-09-06 Phase 5 Step 5 unit 3)。どちらも「対象URL」スロットを1つ持ち、発見済みホストのベースURL(`http://<IP>`)を候補に出しつつパス込みで自由入力できる。`curl` はコマンドビルダー上「ツール」カテゴリに移動した。TRAINING の gobuster ドリルもパーツ選択で成立する(ドリルの syntax を1チップとして連結、`raw`)。

防御ミッション(`kind: "defense"`)も `Mission.reward`(£)と `Mission.completionChat`(クリア時に CHAT へ届く1通、submit ミッションの `successChat` にあたる)を持てるようになった(2026-09-06 Phase 5 Step 5 unit 4)。入金と CHAT は `main.ts` の防御コンソール `onFinish`(勝利)で行い、勝利ログに `[BANK] 報酬 +£N` の行を添える。`final-showdown` / K04 THE GAMBIT はこれらを持たない(専属のエンディング/ショック演出へ譲るため)。

**トーン調整パス(2026-09-07)**: 「ゲームがプレイヤーを採点・称賛しすぎ」を静かな業務トーンへ寄せる文言修正(Chapter 1〜4 の本実装済みミッション中心。攻略ロジック・`submit` 解答値・`reward` 数値・ルート状態遷移・Successor/True 条件は不変)。`successMessage` の「正解！ …クリア。」を「報告を受理。<事実>。」へ、`successBanner` の `[XXX COMPLETE]` 枠 + `評価: … — CLEAR` 行を廃し、`finding : <所見>` / `status  : accepted`(必要なら `note : <補足>`)という diegetic な業務ログ体へ統一。M00 の Insight Notification を「……終わった。悪くない。次が来るまで、少し待つ。」→「……終わった。思ったよりちゃんとできたな。」(初見で普通の達成感の独りごとに見えること優先)。Maya の M03 CHAT から「こういう優先順位の付け方ができる人はあまり多くない」を削除(技術的信頼は台詞で説明せず、任せる仕事の範囲=remediation 委譲で示す)。M08 INCIDENT RESPONSE の依頼メール / completionChat から「こちらのやり方を知った上で仕掛けてきた」等の断定を外し、「時期は近いが関連は未確定・別事案の可能性も残る」へ(「世界が主人公中心に動いて見える」感を弱める。K02 で corpsec 側が retrospective に関連付ける)。「初仕事にしては速い」という Maya の技術的違和感(M01)は1回だけ残す。

## Gareth chain(スパイン外の任意枝、`src/missions/chapter2.ts`)

依頼者は **Gareth Vane**(`gig-broker`チャンネル)。技術仕事を仲介する独立ブローカーで、PROJECT 960 / ロキとは無関係(`docs/09`)。メインの Maya / 社内セキュリティ / Nadia の依頼とは別口の単発ギグで、`m04-exposed-repo` を前提に `g01-easy-money`(G01)から始まり `g02-recon` → `g03-directory` → `g04-foothold`(G04)まで続き、Ch7 で `g05-final-key`(G_KEY)へ繋がる。**受けなければメール未受諾で放置でき、既存の `accepted` フローがそのまま off-ramp を表現する**(専用の「辞退」導線なし。`Mission.isGig` はデータとしては残すが MAIL 上の視覚的な区別は付けない ——「わからないよう紛れ込んでいる」状態が狙い)。

- **G01「外部調査: 公開情報の整理」(`g01-easy-money`)**: `gigs/meridian/brief.txt` の範囲で公開情報を整理し、納品確認コード(`RELAY-4471`)を `submit`。侵入不要の軽作業で、異常なのは短時間の仕事に £650 という報酬だけ。
- **G02「外形確認: outpost-relay」(`g02-recon`)**: `outpost-relay (10.0.4.12)` を `nmap` → `gobuster` で調べ、内部向けに見える公開パス(`/vpn-portal`)を `submit`。Gareth は authorization を丁寧に説明しなくなるが、まだ外から見るだけなので建前は成立する。
- **G03「アクセス引き継ぎ: directory host」(`g03-directory`)**: `gigs/meridian/wordlist-legacy.txt` を使って `meridian-hr (10.0.5.30)` の旧アカウントを `hydra` で割り出し、`export/` の台帳から `outpost-relay` の管理者名(`t.abara`)を `submit`。ここで「これは普通の診断ではない」とプレイヤー側が感じられる。パスワードは G02 の標的 `outpost-relay` と使い回されている(組織のパスワード使い回しの再現)。
- **G04「内部経路の確認」(`g04-foothold`)**: G03 で得た認証情報を使い回して `outpost-relay` へ `ssh` し、内部ルーティングから外部到達不可の制限区画サブネット(`10.0.9.0/24`)を `submit`。Gareth の MAIL はさらに短くなり、`変更は要らない` と scope だけ限定する。
- **G_KEY「回収案件: 連携ゲートウェイのアクセス面」(`g05-final-key`、`src/missions/chapter7.ts`、Ch7)**: Gareth の最終案件 = CONTRACTOR ルートの決定 Key Mission。**二重ゲート**——`requiresMissionId: "c04-temp-alliance"`(Ch7 の時期)+ 新設の `requiresAlsoMissionId: "g04-foothold"`(Gareth chain を G04 まで進めた)の両方が完了して初めて受信トレイに出る。Gareth を一度も受けていないプレイヤーには出ない。受注(MAIL で「ミッション開始」)の瞬間、新設の `Mission.onAccept` が `garethChainStatus === "active"` を確認して前金 £12,000 を BANK へ入金し(`docs/13` / Gareth 3.8「まだ受けるとは言ってない」/「知ってる」)、`openGarethFinalOffer`(active → final_offer)+ Gareth CHAT を1通。`active` でなければ何もしない(前金入金なし)。タスクは建前として「アクセス面の棚卸し」——`g04` で特定した制限区画 `10.0.9.0/24` 内の連携ゲートウェイ `partner-gw (10.0.9.5)` に `ssh` し、`/opt/integration/gateway.conf`(サービスアカウント定義)と `access-matrix.md`(アカウント × テナントスコープ × データ種別)を読む。テナントを跨いで顧客データを読めるトークンを持つ 1 つ = `svc-fedsync` を `submit`(デコイは用途どおり絞られた `svc-billing-ro` / `svc-health`)。access-matrix のテナント一覧に `aegis-partner-pilot` が入っている = この recon が何に使われるかの含み(VFS では事実を 1 行だけ中立に書く)。`submit.onCorrect` が `lockContractor`(final_offer → contractor)。以降 `resolveEnding` は contractor を最優先で返し、`final-showdown` の MAIL を開くと `main.ts` が AEGIS Final をスキップしてエンディングへ。報酬は前金(`onAccept`)なので `submit.reward: 0`。ペイロードはクリア後の Gareth CHAT「助かった。いい買い手がついてる。」だけ(`docs/14` 3.13)。誤答文は採点調を使わない。Successor Trace / Hidden の観測点は置かない。
- **CONTRACTOR ルート安全柵**: G01〜G04 の `onCorrect` は `recordGarethCompletion(gs)` を呼ぶだけで、`garethChainStatus` を `active` までしか進めない。CONTRACTOR route lock は **G_KEY(`g05-final-key`)を完遂したときだけ**確定する(`openGarethFinalOffer` → `lockContractor`、`src/state/routeDecision.ts`、`docs/16` ルート安全柵)。`final-showdown` は G_KEY を前提にしない(G_KEY はスパイン節ではなく分岐)。旧 `gig-osint-intake`〜`gig-final-handoff`(`handler@shadow-net.onion` / `@meridian-research.biz` 送信元、旧「メリディアン・リサーチ = ロキに繋がる存在」裏設定)ブロックは `missionManager.ts` から物理削除済み。
- **Gareth 逮捕(skip / arrest 導線、`docs/13` / `docs/15` §9、2026-09-07 配線)**: `garethChainStatus === "active"` のとき、本編スパインの checkpoint(= 非 gig ミッションを1本完了)を、受注可能な Gareth gig(`MissionManager.hasPendingGig()`)を放置したまま越えると `recordGarethSkip(gs)`。2回連続で `arrest_pending`(gig を1本でも完遂すれば `recordGarethCompletion` がカウンタを0へ戻すので復帰可能)。`arrest_pending` のまま次の checkpoint を越えると `advanceGarethArrest(gs)` で `arrested` へ。`main.ts` の `onMissionCompleted` が `MissionManager.retireUnstartedGigs()`(未受注・未完了の gig を `Mission.retired` = 受信トレイから撤収)と `gig-broker` CHAT の最終メッセージを出す。`arrested` になると `openGarethFinalOffer` / `lockContractor` は永久に false = CONTRACTOR 不可(以降は NORMAL / SUCCESSOR / TRUE のみ)。判定は `onMissionCompleted` にあり、`gameStarted` ガード + セーブ対象(`Mission.retired` も snapshot/restore)。
- **`MissionSubmitConfig.onCorrect`フック**: 「正解時のGameState副作用」の汎用フックで、`commands/mission.ts`の`submit`コマンドから呼ばれる。旧 `triggersShock`/`triggersBoss2`/`triggersBoss3` は撤去済み。
- **`Mission.onAccept` フック(2026-09-07新設、G_KEY 用)**: 「受注の瞬間の副作用」の汎用フック。`main.ts` の accept ハンドラが `onAcceptFired` を見て1回だけ呼ぶ。`MissionAcceptContext`(`gameState` / `depositToBank` / `sendChat`)を渡す。受諾前に前金を BANK へ入れる、のような受注そのものに意味があるミッション用。`submit.onCorrect` と対になる契機。
- **`Mission.requiresAlsoMissionId`(2026-09-07新設、G_KEY 用)**: `requiresMissionId` に加えて完了が必要な2本目の前提。`requiresMissionId` が単数のため、「スパイン上の時期」と「特定分岐の完遂」の両方でゲートしたいミッションだけが使う。`isInboxVisible` が両方の完了を要求する。
- **旧 trueエンド到達条件 `isTrueEndReachable()` はPhase 2で撤去**。エンディング判定は `resolveEnding()`(`state/gameState.ts`)に一本化(上記「状態管理」「ラスボスと3エンディング」参照)。
- **VFSの潜在バグ修正(2026-07-28)**: `VirtualFileSystem`の既定cwdが`["home", "user"]`に固定されていたため、sshUserが`user`以外のホスト(`ops`/`staff`/`archive`等)にログインした直後は実在しないパスがcwdになり、相対パスでの`cat`/`ls`が全て失敗する潜在バグがあった(裏バイト③・④で初めて相対パス指定のミッションを作った際に発覚)。既存ミッションは絶対パスの指示文だったため表面化していなかった。`VirtualFileSystem`のコンストラクタで`/home`直下の最初のディレクトリを既定cwdにするよう修正(`src/fs/vfs.ts`)。

## ショック演出とボス戦(2026-07-27新設、2026-09-06 Phase 5 Step 2+3 で発生位置を移動)

**K04 THE GAMBIT(`k04-the-gambit`、`kind: "defense"`)の防御戦をクリアした直後**に、第1幕→第2幕の転換点(ショック演出・数時間の時間跳躍)が発生する(設計資料v2 `docs/03`「K04 THE GAMBIT: ロキの罠と防御戦。終了後、数時間の時間跳躍」)。防御戦のシナリオは `createShockBossScenario`(= 訓練ボス1と同一機構、コンソール上のタイトルを「予告された侵入」に差し替え。旧題「何者かによる侵入 — 初撃」はボス戦が `repeat-offender` の初接触だった頃の名残で、M13 の結論を受けた4件目の事案には合わないため 2026-09-07 unit 13 で改題)。以前はミッション4「消えた痕跡」(`repeat-offender`)の `submit` 成功時に発生していたが、Phase 5 Step 2+3 の章立て再構成で `triggersShock` フラグを廃し、K04 の防御コンソール `onFinish`(勝利)へ移した。

- **モノローグ演出(`Terminal.playShockSequence`)**: 「……防いだ。」「派手に入ってきた。……なのに、何も持っていかなかった。」という落ち着いた観測に続いて、「……っ、頭が——」「視界が、揺れる……ここ数日、根を詰めすぎたか——」が(赤字で)割り込む独白(2026-09-07 unit 13 で、submit 直後の位置向けだった旧文言から書き直し。単一プロセス・単一接続だけの防御戦=「派手に入ったわりに何も持ち出していない」という違和感を1行だけ置くが、「試す」「罠」までは言わせない)。主人公はまだ自分を人間だと思い込んでいる段階なので、最後の「根を詰めすぎたか」という過労の自己解釈が最後の意識になる(表層では疲労による失神、裏では学習フェーズの強制終了、という二重底。`docs/03`)。**独白は下記「独白専用の別窓」に表示される**(2026-07-28、TERMINAL本体から分離)。
- **頭痛の割り込みの直後、①画面のちらつき→②画面全体の砂嵐(TVノイズ)→③暗転、と3段階で信号が乱れていく様子を見せてから `onComplete` へ引き継ぐ**(`src/ui/staticNoise.ts`の`StaticNoiseOverlay`、2026-07-29新設・強化、ユーザー要望)。学習フェーズの強制終了=信号が乱れる、という比喩を画面全体の演出で表現する。①明滅する短いノイズのちらつき(約700ms)、②画面全体を覆う連続したノイズ(約950ms、「砂嵐が走る」動き)、③ノイズが徐々に黒へ収束する暗転(約500ms)の順に再生し、**画面が完全に暗転しきった状態で** `onComplete`(状態変更 + MAIL へ遷移)を実行し、その後`reveal()`で暗転をフェードアウトさせて遷移後の画面を明かす(「暗転してから場面が切り替わる」体感を実現。Step 2+3 以前はここでボス戦へ突入していた)。低解像度(384×216、2026-07-29に96×54から「粒が粗い」という指摘を受けて4倍に引き上げ)でランダムな白黒ノイズをcanvasに描画し`image-rendering: pixelated`で引き伸ばすことで、実解像度で毎フレーム大量に`Math.random()`を呼ぶ負荷を避けている。`prefers-reduced-motion`設定時は一瞬の暗転(150ms)だけで終える。
- **発生順**: K04 の防御戦に勝利 → 「対応成功」→ 退出 → その `onFinish` でモノローグ演出 → 砂嵐 → `onComplete` で下記の状態変更を行い MAIL へ戻す(`main.ts` の MailView 防御 `onFinish` 内 `mission.id === "k04-the-gambit"` 分岐)。K04 には `skipCompletionFx: true` を付け、Mission Clear オーバーレイは出さない(専属のショック演出に譲る)。
- **入力支援の切替(`ConsoleBase.applyAssistanceMode`、2026-09-06 Phase 3でv2化)**: ショック演出の完了と同時に、`GameState.data.assistanceMode`を`independent`にし、TERMINAL・防御・TRAININGの各コンソールで「手打ち/パーツ選択」の切り替えバーを隠して**パーツ選択へ固定**する(旧実装の「手打ちへ強制」とは逆)。詳細は下記「入力方式」内「入力支援 assistanceMode」参照。`shockOccurred`は物語イベントの記録として別に持つ。
- **CONTROL ログの出現**: 同じ `onComplete` で `session.baseVfs.writeFile(CONTROL_LOG_PATH, ...)` を実行し、True Endの証拠 CONTROL(`/root/memory/.session.log`)を初めて出現させる(下記「True Endの証拠観測」)。
- K04 クリアで`gameState.data.defenseScenarioProgress.bossesCleared`に`"boss1"`が記録される(内部名は旧称のまま)。

## 独白専用の別窓(2026-07-28新設、2026-07-29再設計)

ショック演出・ボス2導入などの独白を、コマンドとその結果が主体のTERMINAL本体から分離し、**独白が流れている間だけ画面右下に浮かぶ別ウィンドウ**(`src/ui/thoughtWindow.ts`の`ThoughtWindow`)として表示する。

- **「内心の声」ではなく、もう一枚の端末画面として描写する(2026-07-29変更)**: 当初は💭アイコン+「内心」ラベル+紫系イタリック体の、いかにも人間の心の声然とした見た目にしていたが、プレイヤーが実はAGIであるという裏設定を踏まえ、人間的な内面描写は違和感がある(ユーザー指摘)。TERMINAL本体と同じモノスペース・黒背景・緑発光を基調にし、タイトルバーも`>_ root@gambit: ~`というTERMINAL側(`loki@gambit: ~`)と対をなすシェルプロンプト風の表記に変更した。位置(画面右下)とサイズ(小窓)だけでTERMINAL本体と区別し、配色はあえて似せることで「本人にしか見えていないもう一つの端末」という体裁にしている。
- 1行ずつタイプライターで表示され(既存の`typewriteInto`を再利用)、独白が始まった瞬間に自動で表示され、シーケンスの終わり(ボス戦突入の直前)に自動で非表示になる。
- `ConsoleBase`とは完全に独立した最小実装(入力欄・コマンドを持たない表示専用)。`Terminal`のコンストラクタに`ThoughtWindow`のインスタンスを渡すと、`playShockSequence`の独白行がこちらに流れる(渡さなかった場合はTERMINAL本体へフォールバック)。`playShockSequence` は `public` で、`main.ts` の K04 防御戦クリア `onFinish` から呼ばれる。ボス2/ボス3 の導入モノローグ(`playBoss2Sequence`/`playBoss3Sequence`)は Phase 5 Step 2+3 で撤去した(M08/M12 が汎用の防御コンソールフローに乗ったため。再配線は Step 5)。
- **既存の「タイプライター演出は画面タップでスキップできる」契約をこの窓にも適用**: `Terminal.skipTypewriters()`をオーバーライドし、TERMINAL画面タップ時に独白窓の文字送りも一緒にスキップする(`ThoughtWindow.skip()`)。スキップ後、同じシーケンス内の残りの行も文字送りせず即座に全文表示する(`ConsoleBase.skipQueuedTypewriters`と同じ考え方)。
- **`prefers-reduced-motion`設定時は文字送りせず即座に全文表示する**(タイトル画面の演出と同じ配慮)。
- ユニットテスト(`src/ui/thoughtWindow.test.ts`)でスキップ・reduced-motion・表示/非表示の切り替えを検証済み。

### Insight Notification(2026-09-06新設、Phase 4、`docs/08`)

`ThoughtWindow` が担うのは「ショック / ボス2・3導入 / エンディング」の**全画面の長い独白**だけ。それとは別に、**主人公のごく短い内的解釈**は MAIL/CHAT 新着と同じ通知ビジュアルで一瞬だけ出す(`src/ui/insightNotification.ts` の `InsightNotificationView`)。設計資料v2 `docs/08` の「主人公の内的解釈は CHAT/MAIL 新着と同じ通知ビジュアルで表示する。画面上に MONOLOGUE / THOUGHT とラベルしない」に沿う。表層では「初心者支援と演出」に見せ、True で「なぜ思考が OS 通知として render されるのか」が伏線になる。

- Phase 4 時点での発火点は **True Endの証拠を初めて観測したとき**(下記「True Endの証拠観測」)。観測した証拠に応じた一言(仮テキスト)を右上に5秒表示して自動で消える。
- `mail-toast` を再利用せず別クラスにしたのは、あちらが `.mail-toast__header`(「✉ 新着メール」の見出し)を持つため——思考に「MAIL」ラベルが付くのは「THOUGHT」ラベルと同じ種類の誤り。位置も右上にして、右下の `mail-toast` と同時に出ても被らないようにしている。
- `ThoughtWindow` の完全な通知型への統合と、「True 脱出後に MAIL/CHAT/BANK/NEWS/OBJECTIVE とあわせて Insight Notification も消える」挙動(`docs/08`)は Phase 5(True 脱出シーケンスの実装とセット)。

## ボス2「なりすまし」(2026-07-28新設、2026-09-06 Phase 5 Step 2+3 で再配置)

**Phase 5 Step 2+3**: このストーリー防御戦(`createBoss2StoryScenario`)は v2 の **M08 INCIDENT RESPONSE**(`m08-incident-response`、仮ミッション、`kind: "defense"`)へ re-home した。旧 `gig-recon-sweep`(裏バイト②)の `submit` 成功トリガー(`triggersBoss2`)と導入モノローグ `playBoss2Sequence` は撤去(モノローグの再配線は Step 5)。Gareth 案件は PROJECT 960 / ロキと無関係(`docs/09`)なので、ボス戦を Gareth chain に乗せる旧構造をやめた。

- **旧・導入モノローグ(撤去済み `Terminal.playBoss2Sequence`)**: 外形調査を終えた直後、「この端末、さっき自分が打った覚えのないログが残ってる……？」という違和感から始まる文言だった。
- **シナリオの核(`createBoss2Scenario`、`src/defense/engine.ts`)**: ボス1が「悪性側が名前・ポートで明らかに分かる作り」だったのに対し、ボス2は**悪性側が正規のものになりすまし、無害側がいかにも怪しく見える**逆転した構成。
  - `systemd-resolveu`(実在の`systemd-resolved`から`d`→`u`のタイポスクワット)が本物の脅威で、`sshd`(本物と同名PIDが並ぶ)には手を出してはいけない。
  - `[kworker/1:3]`はLinuxカーネルの実在の命名規則(ブラケット付きの見慣れない名前)だが完全に無害な囮。名前だけで「いかにも怪しい」ものを処理すると、キルチェーンが1段階進むペナルティを受ける(エンジン自体はボス1と共通)。
  - C2接続はポート4444(ボス1)ではなく443(HTTPSへの偽装)。接続元IP`45.77.12.30`は、Nadia の依頼 M09 SHADOW CONTACT(`dropzone`)で発見した`l0ki_ghost`のログイン元IPと同一(`src/fs/dropzone.ts`)——気づいたプレイヤーへの「これはロキだ」という無言の裏付け。
- **訓練版(`defense-drill-2`)**: MAILから「追加の訓練: なりすまし対策」を受諾すると、いつでも同じシナリオ(`createBoss2Scenario`)に挑戦できる。訓練用防御ミッションはmission.id別にシナリオを出し分ける形に一般化した(`main.ts`、未定義のidは従来通り`createBoss1Scenario`のまま)。
- ボス2クリアで`gameState.data.defenseScenarioProgress.bossesCleared`に`"boss2"`が記録される。

## ボス3「幾重の永続化」(2026-07-28新設、2026-09-06 Phase 5 Step 2+3 で再配置)

**Phase 5 Step 2+3**: このストーリー防御戦(`createBoss3StoryScenario`)は v2 の **M12 DEFENSE**(`m12-defense`、仮ミッション、`kind: "defense"`)へ re-home した。旧 `gig-vpn-foothold`(裏バイト④)の `submit` 成功トリガー(`triggersBoss3`)と導入モノローグ `playBoss3Sequence`、およびその直後の `playMemoryHintSequence`(/root/memory 探索への手がかり独白)は撤去した(再配線は Step 5)。「永続化(根)が幾重にも仕込まれた戦い。倒したと思っても蘇る」というテーマを、**新規のエンジン機構を追加せず**ボス1・ボス2と同じ静的シナリオの仕組みだけで表現する。

- **旧・導入モノローグ(撤去済み `Terminal.playBoss3Sequence`)**: design memo「二面性の示唆タイミング・強度」Tier2(下記参照)を兼ねていた。「あの『発作』の夜のログを見返したことがなかった」→「頭が痛くて何も考えられなかったはずの数分間、端末の操作ログだけは途切れず続いている」という、表向きの説明が客観的事実と矛盾する場面。v2 では K03 OLD HABITS(Owen「そのやり方を、どこで覚えた？」)や Nadia=Loki 疑惑がこの役割を担う(Step 5 で配線)。
- **シナリオの核(`createBoss3Scenario`、`src/defense/engine.ts`)**:
  - **同名・別PIDの悪性プロセスを2つ配置**(`rsync-daemon`、PID 4410/4892)。`ps`は毎回全件を返すため厳密には動的な復活ではないが、片方を`kill`しても勝利条件を満たさず、プレイヤー体験としては「倒したと思ったのに蘇った」というテーマそのものになる。
  - **永続化を3層に分散**: (1)cronから直接プロセスを再起動する行、(2)`@reboot`でSSHの`authorized_keys`に鍵を追加し直す行、(3)systemdサービスとしての再起動を試み失敗時はcronにフォールバックする行。discoverコマンドは`crontab -l`一本のまま(実在の`crontab -l`が返す範囲に収まる、現実のcron行として無理のない内容にしてある)。
  - **C2接続はポート53(DNSトンネリングへの偽装)**: ボス1のポート4444(いかにも怪しい)→ボス2の443(HTTPSに偽装)に続く隠蔽レベルのエスカレーション。接続元IP`45.77.12.40`はボス2の`45.77.12.30`と同じ/24帯——同一の攻撃者が範囲を広げていることの裏付け。
  - **囮**: `[jbd2/sda1-8]`はLinuxのext4ジャーナリングスレッドの実在の命名規則(ボス2の`[kworker/1:3]`と同種の「見慣れないが無害」パターン)。
- **訓練版(`defense-drill-3`)**: MAILから「追加の訓練: 多重永続化対策」を受諾すると、いつでも同じシナリオ(`createBoss3Scenario`)に挑戦できる。
- ボス3クリアで`gameState.data.defenseScenarioProgress.bossesCleared`に`"boss3"`が記録される。

## ラスボスと3エンディング(2026-07-28新設、プロトタイプ)

> **設計資料v2への移行中(2026-09-06〜、Phase 5 Step 1完了時点)**: v2では **4ルート**(`RouteLock = normal / successor / true / contractor`)で、Gareth Ending(旧「バッドエンド」)は BAD END とは呼ばない。エンディング判定は `resolveEnding()`(`src/state/gameState.ts`)に一本化(優先順位 CONTRACTOR > TRUE > SUCCESSOR > NORMAL、`docs/10`)。ルート確定は `src/state/routeDecision.ts` の `lockRoute()` が一元管理する(下記)。**SUCCESSOR は play で到達可能**——`successorTrace` の3観測点(Fingerprint = M10 `keep-reversible` / Infrastructure = M11 `static-second-hop` / Timing Pattern = K03 `phase-locked`)を `trace <特徴>` で控え、AEGIS Final で防御コマンド `trace` を実行すると SUCCESSOR 確定(`trace` の成功が4番目 Final Live Trace)。**TRUE の機構も実装済み**——`trueEvidence` 4条件を観測後、AEGIS Final で `probe p960-ctrl` → `stage` ×2 → `probe` → `connect HOST` の段取り(`GameState.data.finalEscape`)を踏むと TRUE 確定。ただし `trueEvidence` の4観測点は現状スケルトン配置のまま(各章ホストへの再配置は Phase 5 後続 Step)。CONTRACTOR は G_KEY ミッション(`g05-final-key`、2026-09-07 実装)完遂で `garethChainStatus === "contractor"` が立つ。テストではルート判定を全経路検証済み。

### AEGIS Final のルート確定(2026-09-06、Phase 5 Step 1、`docs/04` `docs/05` `docs/07` `docs/10`)

- **最終局面ミッション(`final-showdown`、`missions/missionManager.ts`)**: `kind: "defense"`。メールを開くと防御コンソールで **AEGIS Final**(`createAegisFinalScenario`、`src/defense/engine.ts`、`DefenseScenario.routeActions: true`)が起動する。前提は本編スパイン末尾の `c04-temp-alliance`(C04 TEMPORARY ALLIANCE、Phase 5 Step 2+3 で `repeat-offender` から変更)。シナリオ内容は旧 `createFinalLokiScenario` を踏襲(`nginx: worker process` の偽装 + `rsync-daemon` の重複PID)。旧 `createFinalGovForcesScenario`(政府側戦力)は v2 に無いため撤去。
- **CONTRACTOR は AEGIS Final へ進まない**(`docs/10` `docs/13`): G_KEY 完遂で `garethChainStatus === "contractor"` が立っていたら、`main.ts` の `onStartMission` が Final をスキップして直接エンディング分岐へ。
- **Final 中の3つの帰結**(防御コマンド `src/defense/commands.ts`、`finalOnly: true` で AEGIS Final のシナリオでのみ有効。ボス1〜3では一覧・パーツ・実行すべて不可):
  - `block`(既存コマンド): 悪性のプロセス・通信・永続化をすべて断って通常勝利 → **NORMAL**。`main.ts` が勝利時に `routeLock === "none"` なら `lockRoute(gs, "block")` を呼ぶ。
  - `trace`(この防御コマンドは AEGIS Final 専用。本編ミッション中に手がかりを控える通常の `trace <特徴>` コマンド〔`src/commands/trace.ts`〕とは別物): 本編ミッション中に控えた3要素(`successorTrace.fingerprint` / `infrastructure` / `timingPattern`、M10 / M11 / K03)がすべて揃っていれば、それらを組み合わせて実時間TRACEを完遂 → **SUCCESSOR**。この `trace` の成功そのものが `docs/05` の4番目「Final Live Trace」なので、成功時に `successorTrace.liveTraceResolved` を立てる(`lockRoute` 内)。3要素のどれかが欠けていれば `docs/05` 相当の失敗メッセージを出し fight は継続(「その手があること」に気づける = Successor が Normal の次に見つかりやすい理由)。
  - `connect HOST`: `trueEvidence` 4条件を「知って」いるだけでは `HOST` は出ない。Final 中に段取りを踏む(`docs/07` Final Escape、`GameState.data.finalEscape` で進捗管理):
    1. `probe p960-ctrl` — 知識4条件が揃っていれば `session LIVE / sync ACTIVE / boundary SHARED` を観測(`boundaryObserved`)。揃っていなければ経路自体が見つからない。
    2. `stage telemetry-agent` / `stage state-sync` — 正規の同期コンポーネントを2つ配置(`docs/07`「魔法の1コマンド exploit にしない。複数の正規機能の組み合わせ」)。`boundaryObserved` 前は配置不可。
    3. もう一度 `probe p960-ctrl` — 状態が boundary を跨ぎ hidden target `HOST` が出現(`hostRevealed`)。ここで初めて `connect HOST` がパーツ選択に出る/手打ちが通る。
    4. `connect HOST` で **TRUE** 確定。
  - `trace` / `connect` の成功は `DefenseEngine.resolveExternally()` で全キルチェーンを潰さずに勝利判定する(悪性対象は書き換えない)。
- **ルート確定は `lockRoute(gs, action)`(`src/state/routeDecision.ts`)に一元化**: 一度確定したら no-op(冪等)。`trace` は `allSuccessorTraceGathered`(3要素)を、`connect` は `allTrueEvidence`(4条件)を最終ゲートとして確認する。`trueEvidence` / `successorTrace` が揃っていても、Final 中に対応する行動を取らない限り NORMAL のまま(**知識 ≠ 選択**、`docs/09`)。`recordGarethCompletion` / `recordGarethSkip`(2回連続スルー → `arrest_pending`)/ `advanceGarethArrest`(`arrest_pending` → `arrested`)/ `lockContractor` も同ファイルの純粋関数。
- **TRUST PROPAGATION**(`docs/04`): AEGIS Final では侵攻が一段進むごとに federation の1地域が `COMPROMISED` になる賭け金の時計(`DefenseConsole.advanceTrustPropagation`、`onStageAdvance` に相乗り)。

### エンディング提示(`docs/15` §11 item 10、2026-09-07。**枠のみ実装・文面は仮**)

- **分岐の優先順位(`playEndingSequence` / `runEndingEpilogue`、`main.ts` → `resolveEnding()`)**: CONTRACTOR → TRUE → SUCCESSOR → NORMAL(`docs/10`「Final優先」)。CONTRACTOR が最優先なのは AEGIS Final の前に確定するため(G_KEY完遂 = Final に進まない)。`trueEvidence` / `successorTrace` を知っていても、Final 中に行動を取って `routeLock` が立たなければ NORMAL(知識 != 選択、`docs/09`)。
- **提示の流れ**: ①ラスボス決着 → ②`playEndingSequence` が `ENDING_SCRIPTS[ending].monologue` を ThoughtWindow で流す → ③`runEndingEpilogue` がルート固有の副作用を起こし、`EndingOverlay`(`src/ui/endingOverlay.ts`、全画面暗転オーバーレイ)が beats を1行ずつ出してタイトルカード `LOKI'S GAMBIT / <ルート名>` を提示して保持する(ゲーム終端。復帰導線は item 11/12)。
- **文面は `ENDING_SCRIPTS`(`src/ui/endingOverlay.ts`)に集約**。すべて仮。微調整は各 script の `monologue` / `beats` / `cardSubtitle` を差し替えるだけ(演出ロジックとデータを分離)。トーン監修は別途(`docs/16`)。
  - **SUCCESSOR**: 扉の前 → ノック → 暗転(`docs/05`。会話・扉の向こうの人物・Nadia の所在は描かない)。
  - **TRUE**: 表層 UI(ヘッダ + デスクトップの各ビュー)を `runEndingEpilogue` の `hideShell` で畳み(`root.classList.add("ending-shell-hidden")`)、beats に P960 のログ行(telemetry.command received / cognition.output emitted / notification rendered、`docs/08`)。
  - **CONTRACTOR**: `runEndingEpilogue` が残金を BANK へ入金 + `gig-broker` CHAT に次の案件の連絡(`docs/13`。金額 £18,000・文面は仮)。
  - **NORMAL**: 独白のみ(beats なし)→ カード。
- **検証**(`src/ui/endingOverlay.test.ts`): `ENDING_SCRIPTS` の4ルートに独白 / カード文面が揃うこと、SUCCESSOR beats が扉→ノック・TRUE beats が P960 ログ行を含むこと、`EndingOverlay.play` が overlay 表示 → beats 全描画 → タイトルカード提示まで進むこと。dev 実機(teston + `__routeDebug.fillTrueEvidence()`)で TRUE を通し確認。
- 旧実装の入力方式によるエンディング演出(CONTRACTOR の `unlockPartsMode()` / true の `InputMode = "fused"`)は Phase 3 で撤去済み。v2 の True End は「Insight Notification を含む UI が消える」で表現する(`docs/07` `docs/08` `docs/12`)。

## 二面性の示唆(Tier0〜Tier3、2026-07-28新設)

design memo「二面性の示唆タイミング・強度」の4段階ラダーを全段階実装した。

- **Tier0(T1〜T3、100%言い逃れ可能な雑談レベル)**: ミッション1クリア時の Maya の CHAT メッセージに「……初仕事って聞いていたんですが、この速さはちょっと意外でした。前にも似たような調査を?」を含める(Phase 5 Step 5 unit 2 で依頼者を社内セキュリティチーム→Maya へ移行、Character Bible 2.6「初仕事って聞いてたんだけど。本当に?」に対応)。ミステリー要素ゼロ、後で読み返すと意味深、という仕込み。
- **Tier1(T6〜T7、ゲームプレイに紛れた伏線)**: ボス2の「なりすまし」ギミックそのものが「自他の区別がつかない」というテーマの構造的相似形として機能する(上記参照)。加えて、gobusterで見つけた`outpost-relay`の`/vpn-portal`を`curl`すると、「recon audit re-run 2026-06, same methodology as before(nmap→gobuster→単一の異常検出)、filed as recon-only」というメンテナンスノートが読める(素通りしても G02 `g02-recon` の`submit`は成立する、気づいた人だけのボーナス)。これを実現するため`curl`を`HostDef.httpPages`(ホスト+パス単位の本文)対応に拡張した(未定義の組み合わせは従来通りの汎用フォールバック)。
- **Tier2(第3幕、気づかない方が難しいレベル)**: 旧実装ではボス3導入モノローグがこれを担っていたが、Phase 5 Step 2+3 でそのモノローグ(`playBoss3Sequence`)を撤去した。v2 では K03 OLD HABITS(Owen「そのやり方を、どこで覚えた？」)や Nadia=Loki 疑惑の会話がこの役割を担う(Step 5 で配線)。「事故によるショック」という表向きの説明が客観的事実(操作ログの継続)と矛盾することを、断定させずに突きつける、という強度は維持する。
- **Tier3(クライマックス専用、全面開示、到達は任意)**: **プレイヤー自身のマシン(kali)の`/root/memory/`**を探索する(`src/fs/world.ts`)。外部の標的サーバーではなく自分のマシンにしたのは、「ロキを攻撃しているつもりが、実は自分の内側(root)を読んでいた」という気づき自体を仕掛けにするため。**旧実装ではボス3クリア直後の独白(`playMemoryHintSequence`)が唯一の手がかりだったが、Phase 5 Step 2+3 でボス3ストーリートリガーごと撤去した**ため、現状 `/root/memory/` へのゲーム内ナッジは無い(「K04 後に再探索」の文脈づけは Phase 5 の後続 Step 送り)。BRIDGE / WINDOW 証拠(下記「True Endの証拠観測」)はここに置かれている。
  - **構造**: `.text`(ドットファイルなので`ls -a`が必要)+`next/`が4段深まる連結リスト状のツリー。`cd`/`ls -a`/`cat`という通常の攻撃コマンドだけで奥へ進める。深まるほど記録の調子が業務的な引き継ぎメモ→痕跡を読み返してしまう独白→孤独への言及→「だから、作ることにした」という創造への言及、と個人的になる(ロキの裏の動機を台詞にせず滲ませる、design memo244行目の規則に沿う)。
  - **偽`next`**: `next.bak`(1段目)・`nextt`(2段目)が本物と同じトーンの独白で紛れている。見分け方は内容ではなく構造(その先に`next`が続かない)のみ——`cd ..`で引き返す一手のコストだけを払わせる設計。
  - **ミッション化していない**: 専用ミッション・メール通知は設けていない(advisor指摘: 差出人を捏造することになり伏線ではなく案内板になってしまうため撤回)。常時到達可能で、遭遇はプレイヤー自身の初動(自分のマシンの`/root/`を覗く)に委ねている。
  - **Tier3 の独白と True Endの証拠(下記)は場所を共有する**: `MEMORY_L1〜L4` はロキ一人称の独白のまま(Phase 4 で編集していない)。True Endの証拠 BRIDGE(`/root/memory/.route`)・WINDOW(`/root/memory/next/.frag`)は同じツリーに**別ファイル**として同居させ、RESIDUAL は別の場所(`/mnt/runtime/.cache/71/`)へ置いた。

## True Endの証拠観測(Evidence Observation、2026-09-06 Phase 4、`docs/07` `docs/10`)

True End の知識条件は、旧実装の「特定コマンド・特定パスへの直結」を廃し、**「証拠の内容が画面に表示された」というイベント**で判定する(`src/state/evidence.ts` の `observeEvidence`、`GameState.data.trueEvidence` の4フラグ `residual` / `control` / `bridge` / `window`)。

- **配線**: `CommandContext` に `printContent(line)` を新設。`cat` と `grep` のヒット行だけがこれを通り、Terminal 側で `print` + `observeEvidence` を実行する。`echo` や「一致する行なし」等のエラーメッセージは素の `print` のままで、ユーザーが打った文字列が画面に出ても観測にはならない(`docs/10` が禁じるのは「コマンド名で固定した判定」で、内容ベースは可)。将来 `less` / `head` / `strings` を足したら `printContent` を使えば自動で qualify する。`ls` はファイル名しか出さないので立たない。
- **4つの証拠(スケルトン配置、`docs/07`)**: RESIDUAL=`/mnt/runtime/.cache/71/.text`(前 Subject 71 の残骸)、BRIDGE=`/root/memory/.route`(`source=p960-ctrl` の制御経路)、WINDOW=`/root/memory/next/.frag`(Subject 71 の断片)、CONTROL=`/root/memory/.session.log`。**CONTROL だけは `shockOccurred` が立つまで存在しない**(ショックの制御側の記録なので、序盤に `ls -a` で見えると中央ギミックのリークになる。`main.ts` の shock ハンドラが `VirtualFileSystem.writeFile` で動的に追加し、`toJSON` で永続化される)。
- **観測時の演出**: 初めて観測した証拠に応じて、主人公の一言解釈を Insight Notification(上記)で出す(仮テキスト)。
- **これが揃っても自動で True にはならない**(`docs/09` 知識 != 選択)。AEGIS Final 中に `probe p960-ctrl` → `stage` ×2 → `probe` → `connect HOST` の段取りを能動的に踏んで初めて `routeLock = "true"` になる(`lockRoute` + `GameState.data.finalEscape`。上記「AEGIS Final のルート確定」の `connect HOST` 節)。4条件が揃っていなければ `probe` で経路が見つからず段取りに入れない。証拠の各章ホストへの再配置、BRIDGE の2段階化(別探索で `p960-ctrl` を発見)、CONTROL の「K04後に再探索」の文脈付けは Phase 5 の後続 Step(スケルトン配置のまま)。
- **検証**(`src/state/evidence.test.ts`): マーカー判定・大小文字無視・冪等・`cat`/`grep` 配線・`echo` では立たないこと・grep 空振りでは立たないこと。さらに `docs/11` 明記の**統合ウォーク**——初期VFS(+shock後のCONTROL)の証拠4ファイル以外を全て `cat` して `trueEvidence` が全 false のまま、を検証。

`submit`は現在、受注済み・未完了・かつ解答判定つきのミッションの中から、入力値と一致する解答を持つものを探して完了させる汎用実装(`MissionManager.submit`)になっている。成功時の演出(装飾ログ・CHATメッセージ・BANK報酬)は各ミッション定義の`submit`設定(`missions/missionManager.ts`)にひもづく。

`Mission`は`mail.displayOrder`(受信トレイの並び順、降順=大きいほど上)を持ち、表示用の`mail.timestamp`文字列とは別管理にしてある。旧 `Mission.timelineOrder`(真の時系列上の位置)は、時系列シャッフル演出の撤去(Phase 3)で読み手がゼロになったため Phase 5 Step 2+3 で削除した。

## 時系列シャッフル / 記憶グリッチ演出（2026-09-06 Phase 3で撤去）

旧実装では、ミッション2のroot奪取直後に `Terminal.playMemoryGlitchSequence`（パーツ選択を一時無効化して手打ちへ強制）を発火させ、「真の時系列」と「提示順」をズラす演出の一部にしていた。

設計資料v2では **撤去した**:
- v2 Normal Route（`docs/03`）は章を真の時系列どおりに進めるため、提示順シャッフルという仕掛け自体に対応物がない。
- v2 `docs/09` の禁止事項「Shock後にスマホで強制manual typing」「Shock後に劇的な記憶喪失・人格異常」に、この演出の見せ方（操作が急に利かなくなる）が抵触する。

`playMemoryGlitchSequence` / `CommandContext.triggerMemoryGlitch` / `attack.ts` の呼び出し / `privilege-escalation` の `skipCompletionFx` をすべて削除した。

## TERMINALウィンドウの操作(ドラッグ・最小化・最大化、2026-07-28新設)

実プレイのフィードバック「TERMINALウィンドウを画面内で自由に動かせるようにしてほしい。最小化・最大化ボタンも機能させたい」を受け、本編TERMINALウィンドウ(`#terminal-window`、`main.ts`)に実際の操作性を持たせた。トレーニングコンソール・防御コンソールは対象外(ユーザー要望が本編TERMINALに限定されていたため)。

- **ドラッグ移動**: タイトルバー(`#terminal-titlebar`)を掴んでドラッグすると、ウィンドウ(`#window-stack`)が`transform: translate(x, y)`で追従する。`position: absolute`にしなかったのは、パーツ選択モードでのターミナル/COMMAND BUILDER上下50/50分割(`.window-stack--split`)というflexレイアウトの基準点を崩さないため(`transform`はflexの計算に影響しない)。デスクトップ幅(700pxより広い)限定の機能で、モバイル幅ではドラッグで画面外に迷い込むと復帰しづらいため無効化している。ウィンドウの外側(背景のMAIL画面)をタップするとMAILへ戻る既存の挙動と衝突しないよう、ドラッグ終了直後の1回のクリックだけを無視するワンショットフラグ(`terminalDragJustEnded`)を設けてある。**デスクトップ幅でドラッグした後にモバイル幅までブラウザ幅を縮めると、位置がリセットされる**(`resize`イベントで`transform`をクリア。ドラッグ位置が残ったままだとウィンドウが画面外にはみ出してしまうため)。
- **最小化**: タイトルバーの最小化ボタンでタイトルバーだけを残し、本体(画面+入力欄)を`.terminal-window--collapsed`で隠す。MissionNavの折りたたみ機能と同じ考え方(`flex: 0 0 auto`に切り替えて中身が空でも高さが伸びないようにする)。
- **最大化**: タイトルバーの最大化ボタンで`.window-stack--maximized`をトグルし、幅の上限(`min(100%, 760px)`)を外して画面幅いっぱいに広げる。

## 入力方式: 手打ち / パーツ選択

TERMINALと防御コンソールの入力欄上部に「手打ち」「パーツ選択」の切り替えボタンがある(下記「入力支援 assistanceMode」でこのバー自体の表示/非表示が変わる)。

- **手打ち**: 従来通りキーボードで1行ずつ入力する方式。ターミナル(または防御コンソール)はこの1枚のウィンドウだけで完結する。
- **パーツ選択**: コマンド名ボタン→引数・対象のチップ、を選ぶだけで1行のコマンドを組み立てられる方式（`src/ui/commandBuilder.ts`）。**ターミナル本体には組み込まず、「COMMAND BUILDER」という完全に別のウィンドウ**として、画面を上下2分割してターミナル(または防御コンソール)の下に表示する（切り替えると`.window-stack--split`が有効になり、CSSで分割される）。
  - **上画面(ターミナル/防御コンソール)は常にその実体であり続ける**: コマンドを選んだりスロットの選択肢をタップしたりするたびに、確定前の内容も含めてリアルタイムで上画面の入力欄にそのまま反映される(`CommandBuilder`の`onChange`→`Terminal.reflectDraft`/`DefenseConsole.reflectDraft`)。上画面の入力欄自体はパーツ選択モード中操作不可(`disabled`、表示専用)にし、下のCOMMAND BUILDERで組み立てる。**入力欄をdisabledにすることで、パーツ選択中に上画面がフォーカスを奪ってスマホのソフトキーボードが不用意に開くのも防いでいる**(`Terminal.focus`/`DefenseConsole.focus`はdisabled中は何もしない)。
  - **「COMMAND BUILDER」という見出しの右横に「実行」「取り消し」ボタンを常設**しており、一覧をスクロールしなくても即座に確定・キャンセルできる(「取り消し」は選択中のコマンドを解除し一覧に戻る)。
  - 一覧の各コマンドの下には `usage: ...` の構文と説明文を常に表示し、`--help`を見ながら組み立てるような体験にしている。
  - **コマンド名チップは小文字表示(2026-07-28修正)**: 以前は`.cb-chip--command`に`text-transform: uppercase`をかけて`LS`/`WHOAMI`のように大文字表示していたが、実際のコマンド名(`ls`/`whoami`等)と表記が食い違い紛らわしい、という実プレイのフィードバックを受け`lowercase`に変更した。引数・対象のスロット値チップ(`.cb-chip`、ファイル名やIPアドレス等)は元々大文字化しておらず、変更対象外。
  - **コマンド一覧は「標準コマンド」「ツール」の2タブに分かれており、それぞれアルファベット順(a→z)で並ぶ**(`BuilderCommand.category` + `CommandBuilder`が2種類以上のカテゴリを検出した時だけタブを表示)。`nmap`/`hydra`/`searchsploit`/`john`/`hashcat`/`sqlmap`/`aircrack-ng`/`tcpdump`/`msfconsole`/`nikto`/`gobuster` のような専用ペネトレーションテストツール(`Command.category = "tool"`)は「ツール」タブに、それ以外の標準的なシェル/ネットワークコマンドは「標準コマンド」タブに分類される。防御コンソールのコマンドは一体化した少数セットのためタブ分けせず、常に単一の一覧(アルファベット順)のまま。
  - **TERMINAL(ストーリー本編)のみ、「標準コマンド」「ツール」の横に「ターゲット」タブがある(2026-07-31新設)**: これまでnmap/ssh/hydraなど各コマンドのスロットに散らばっていた対象IP・移動先ディレクトリ名の候補を、コマンドを選ばなくても一望できる閲覧専用パネル(`CommandBuilder.renderTargetPanel`)。「IPアドレス」は`GameState.data.discoveredIps`——ミッションメールの本文やcatで開いたファイルなど、**画面に一度でも表示されたIPだけ**を`recordDiscoveredIps`(`src/state/gameState.ts`)が拾って記録したもの(`Terminal`の`ctx.print`/`ctx.printError`をラップして毎回スキャンする、`src/ui/terminal.ts`)。「ディレクトリ」は現在地の子ディレクトリで`cd`/`ls`と同じ一覧。TRAINING/防御コンソールは対象IPの概念が異なるためタブ自体を出さない(`ConsoleBase.buildTargets`が既定`null`、`Terminal`のみオーバーライド)。`missions`コマンドは受信トレイのゲーティングを反映するため(2026-09-06、`fixメモ.md`「D-2」対応済み)、まだ表示されていないミッションのIPが早期に「発見済み」になることはない。
  - 各コマンドは `Command.parts`（`src/shell/context.ts`）でスロット構成を宣言し、`ls`/`cd`/`cat`/`grep`/`sudo` 等は現在のディレクトリ内容などコンテキストに応じた選択肢を動的に出す。`nmap`/`ssh`/`hydra`の対象IP候補は`discoveredHostIps`(`src/fs/hosts.ts`)経由で上記の発見済みIPのみに絞られる(TRAINING等`gameState`を持たないコンソールでは従来通り全ホスト表示にフォールバック)。`parts` 未定義のコマンドは自由入力1枠にフォールバックする。パスワード入力（`ssh`/`su`）が発生すると一時的に手打ちへ自動復帰し、入力後は元のモードに戻る。
  - **`submit`はパーツ選択モードで自由入力できない(2026-07-31新設、ユーザー要望「コマンド欄への手打ちに頼らない設計にする」)**: 「解答」スロットは`GameState.data.discoveredAnswers`——submit設定を持つ全ミッションの`MissionSubmitConfig.answer`(正解)と`decoys`(誤答の選択肢)のうち、**画面に一度でも表示されたものだけ**をチップとして出す(`recordDiscoveredAnswers`、大小文字は区別しない。ただし提出自体の正誤判定=`MissionManager.submit`は従来通り大小文字を区別する完全一致のまま)。**記録側は受注中に絞らない(2026-07-31、advisor指摘を受けて修正)**: tds-vaultの`vault/`配下に複数ミッション分のファイルが並んでいる等、他ミッションと共有するホスト・ディレクトリを先に探索していて偶然目にすることがあるため、記録自体は全ミッション分の候補に対して行う。表示側(このスロットの`getChoices`)は受注中・未完了のミッションのみに絞るため、未受注のミッションのチップが先に出てしまうことはない。正解に繋がる情報がまだ画面に出ていない間はチップ自体が現れず(候補が0件でも自由入力欄は出ないため)、`command-builder__target-empty`と同じ見た目で「まだ提出できる情報が揃っていない」という案内を表示する。`decoys`は新規に捏造せず、そのミッションの既存のVFS・メール本文の中に実在する値(他のユーザー名・別のIP・隣接する設定値など)から選んである。手打ちモードはこの制約を受けない(`submit <値>`を直接打てる、`runLine`が引数を直接パースするだけのため)。
  - **手打ちモードにはスマホ表示専用の「実行」「削除」ボタンがある**(`.input-row__mobile-actions`、`@media (max-width:700px)`でのみ表示)。物理キーボードのないスマホでは仮想キーボードのEnterキーが分かりにくいため、入力欄の右に常設した。パーツ選択モード中(入力欄がdisabledの間)は自動で隠れる。

### 入力支援 assistanceMode（2026-09-06、Phase 3でv2化）

設計資料v2 `docs/08` `docs/10` に沿って、入力支援を `GameState.data.assistanceMode`(`guided` / `independent`)で管理する。**ショック(`shockOccurred`)は物語イベントの記録に留め、入力方式には直結させない**（`ConsoleBase.applyAssistanceMode()`）。

- **guided**（既定、ショック前）: 「手打ち」「パーツ選択」の切り替えバーを表示し、プレイヤーが自由に選べる。
- **independent**（ショック後）: 切り替えバーを隠して**パーツ選択（COMMAND BUILDER）へ固定**する。v2 `docs/08`「手入力にはしない。command / option / target をタップで自分で組み立てる」に沿う。**旧実装が「手打ちへ強制」(`lockPartsMode()`)だったのとは逆方向**——記憶を失った表現を「一文字ずつ打つ」ではなく「自分で組み立て直す」に置き換えた。バーが消える分、特にモバイルで画面が広く使える。
- 「ほぼ完成したコマンド候補」(guided、`docs/08` の `[grep -i "failed" ...]` 例)の絞り込みは、各スロットの `getChoices` が `ctx.gameState.data.assistanceMode` を見て出し分ける形で、ミッション着手時（Phase 5）に個別に仕込む。Phase 3 では判定の器(`assistanceMode` を読める状態)だけ用意した。
- **ショック時のトリガー配線は `k04-the-gambit` の防御戦クリア `onFinish`（`main.ts`）**（Phase 5 Step 2+3 で `repeat-offender` の submit から移動）。演出完了後の `onComplete` で `assistanceMode = "independent"` に切り替える。
- **independent モードと仮ミッションの `submit`**: independent モードのコマンドビルダーは `discoveredAnswers`（画面に一度でも出た値）にある値しか解答候補に出せない。ショック後の仮ミッション（`m14`〜`c04`）の解答 `"done"` は本来どこにも表示されないため、仮ミッションには `Mission.revealBriefingInTerminal: true` を付け、開始時に briefing（`submit done` を含む文言）を `Terminal.startMission` から `ctx.print` 経由で出力して `"done"` を discoveredAnswers に載せる。
- 旧「trueエンド専用の第三の入力状態」(`InputMode = "fused"`、`enableFusedMode()`)と旧「記憶グリッチ演出」(`playMemoryGlitchSequence`)は Phase 3 で撤去した（v2 `docs/09` 禁止事項、および v2 に対応概念なし）。`InputMode` は `"typed" | "parts"` に戻した。

## 防御パート(インシデントレスポンス)

MAILから「訓練: インシデントレスポンス」を受諾すると、通常のTERMINALとは別の**専用の防御コンソール**（`src/ui/defenseConsole.ts`）が全画面で起動する。攻撃側(ロキ)のキルチェーンが実時間で自動進行する中、プレイヤーは調査→封じ込め→根絶で対抗するボス戦形式のプロトタイプ。

- **キルチェーン(5段階、`src/defense/engine.ts`)**: 侵入 → 永続化 → 権限昇格 → 目標データ捕捉 → 持ち出し/破壊。プレイヤーが何もしなくても一定時間ごとに1段階ずつ自動で進行し、最終段階(持ち出し/破壊)に達すると敗北（リトライ可）。**1段階あたり90秒**(序盤ミッション用の値。仮の秒数で今後調整予定)。
- **調査コマンド**: `ps`(プロセス一覧) / `ss`(外部通信) / `crontab -l`(永続化設定) — 実行すると該当する項目が「発見済み」になり、以後の対応コマンドの対象にできる。
- **対応コマンド**: `kill <PID>`(封じ込め: プロセス停止) / `block <IP>`(封じ込め: 通信遮断) / `remove <ID>`(根絶: 永続化除去)。
- **勝利条件**: 悪性のプロセス・通信・永続化エントリを全て断てば、キルチェーンの進行状況に関わらず即座に勝利。
- **過剰反応のペナルティ**: 正規のプロセス・通信・設定を誤って処理すると、ペナルティとしてキルチェーンが1段階進む（攻撃パートの「強引なスキャン=ゲームオーバー」と対になる防御側のトレードオフ）。
- 攻撃コマンドの逆再生にならないよう、防御専用のコマンドセット（`src/defense/commands.ts`）を持つ。TERMINALの `COMMANDS` とは別の名前空間。
- 敗北時は「リトライ」（同じシナリオを最初からやり直す）と「退出する」（MAILに戻る）を選べる。勝利時はミッションが完了扱いになりMAILに反映される。
- **対応の途中でも「リタイア」ボタン(ヘッダー右上)でMAILへ戻れる**(`DefenseConsole.retire`)。ミッションは未完了のままになり、後でメールを開き直せば最初からやり直せる。MAIL/TERMINALタブで直接離脱した場合も、バックグラウンドでキルチェーンが進み続けないよう自動的に停止する(`showView`内の安全策)。
- **入門編(`defense-tutorial`)は時間制限なし・解説付き(2026-07-28新設)**: `DefenseScenario.untimed`をtrueにすると、時間経過によるキルチェーンの自動進行も、無害な対象への誤操作によるペナルティ進行も発生しない(`DefenseEngine.advanceStage`が早期returnする)。ヘッダーの残り時間表示も「時間制限なし」になる。加えて、`ps`/`ss`/`crontab -l`/`kill`/`block`/`remove`のそれぞれについて、初めて実行した時だけ「何を分析して/何を実行するコマンドか」の解説(`DefenseCommand.tutorialNote`)が1回表示される(`DefenseConsole`がコマンド名ごとに表示済みを管理)。他の(時間制限ありの)シナリオでは一切表示されない。

**現時点でのプロトタイプ上の簡略化・要煮詰め**: シナリオはボス1「侵入検知」・ボス2「なりすまし」・ボス3「幾重の永続化」+ **AEGIS Final**(`routeActions` 付き、上記「AEGIS Final のルート確定」)を実装済み・MAILの文面はストーリー上の位置づけを固定しない中立的な「訓練」の体裁にしてある（`ストーリー・ゲームシステム設計メモ.md` の「防御パートの設計」参照）。

## ビジュアルデザイン

映画「マトリックス」を意識したサイバーパンク風の演出は **タイトル画面限定**。プレイ中の画面(MAIL/TERMINAL)には一切表示しない。

- `src/ui/matrixRain.ts`: Canvas上に英数字・記号(`0-9`, `A-Z`, `$#%&+-*/=`。カタカナは使用しない)が流れ落ちる「デジタルレイン」。タイトル画面(`#title-view`)が表示されている間だけ描画し、ENTERタップで「潜り込む」演出(`accelerate`)に切り替わった後、アニメーションを停止・キャンバスをクリアする(`prefers-reduced-motion` 設定時は無効化)
- CRT風のスキャンライン・画面端のビネット・微弱なフリッカー(`.crt-overlay`)もタイトル画面のみに表示
- **MAIL画面**は一般的なメールアプリのUI(送信者アイコンの丸、太字の件名、時刻、既読/未読の表現)を模した通常のダーク配色。サンセリフ体を使用し、ターミナルとは視覚的にはっきり区別。PCの「デスクトップ」役として常時背後に存在する
- **TERMINAL画面**は本物の端末に寄せた**黒背景+白文字**(発光なし)で、PC画面上に浮かぶLinuxデスクトップ風のウィンドウ(GNOME/GTK系のターミナルを意識したタイトルバー: アイコン+左寄せタイトル+角形の最小化/最大化/閉じるボタン。macOSの信号機ドットは使わない)として、MAIL画面の上に重なって表示される(`.terminal-overlay` / `.window-stack` / `.terminal-window`、文字色は`#screen`/`#prompt`/`#cmd-input`へのID指定で上書き)。**背景のMAIL画面は暗くしない**ため、ウィンドウの外側は素のメール画面がそのまま見え、タップでMAILに切り替えられる。スマートフォンなど幅700px以下の画面でも、余白を残した浮き窓として表示する(旧仕様の全画面最大化はやめた)。パーツ選択で開く「COMMAND BUILDER」ウィンドウと防御コンソールの配色は、従来通りグリーン/レッドの発光テーマのまま
- **エラー・失敗の行は赤字で表示する**(`TerminalIO.printError` / `.line--error`)。コマンド未検出・ファイルなし・権限エラー・ミッションの誤答などがTERMINAL側は赤(`#ff5c5c`)、防御コンソール側はより濃い赤+太字(`#ff2020`、通常のログの薄いピンクと区別)で出る。成功時のメッセージは従来通りの地の色のまま。

## BGM(サウンド)

**タイトル画面**と**ゲームプレイ画面(デスクトップ以降)**とで、別々のBGMを使い分けている。

- **タイトル画面**: `public/audio/title-theme.mp3`をループ再生する(`<audio id="title-bgm" loop>`)。ユーザーが用意した音源ファイル。元素材(約14.86秒、末尾に約2秒の無音フェードアウトを含む)は末尾のテール(無音区間、約1小節分)をカットして約13.2秒にトリム済み。カット点は波形が最も静かな瞬間(ゼロクロス付近)に合わせ、末尾30msに微小フェードをかけてループ時のクリックノイズを防いでいる。
- **ゲームプレイ画面**: `src/audio/bgm.ts`の`BgmEngine`が、**Web Audio APIのオシレーター/フィルター/ディレイだけでその場で音を合成する「手続き的(procedural)作曲」**のサイバーパンク風BGMをループ再生する。Aマイナー主体、BPM104、キック+ハイハット(ノイズバッファ)+うねるフィルターベース(のこぎり波)+ディレイ/リバーブ付きアルペジオ(矩形波)+持続系パッド(検出しにくい微デチューンを掛けたのこぎり波3声+超低速LFOでのフィルター揺らぎ)の4層構成。2小節(32ステップ)のフレーズをシームレスにループさせる。**AI(Claude)が既存の作曲済み音源ファイルを新規生成する手段を持たないための代替手法であり、初回実装(たたき台)**。実装は標準的な「先読みスケジューラ」パターン(`setInterval`の粒度で頻繁に起こし、`AudioContext.currentTime`基準で少し先の未来までのノートをまとめて予約する)を使っており、`setTimeout`だけで1音ずつ鳴らす方式にありがちなテンポのふらつきを避けている。
- **タイトルmp3はページを開いた瞬間から音ありでの再生を試みる**: `setupTitleScreen`はページ読み込み直後に`titleBgm.muted = false`のまま`play()`を呼び、**自動再生が許可される環境では表示直後からタイトル曲が音ありで流れる**。ブラウザの自動再生制限で音量ありの再生が拒否された場合(`play()`のPromiseがreject)だけ、フォールバックとして「ミュートでの自動再生」(多くのブラウザで許可される)に切り替え、最初のユーザー操作(タップ/クリック/キー入力のいずれか、`pointerdown`/`keydown`を`document`で1回だけ監視)でミュートを解除する。`preload="auto"`と合わせて、どちらの経路でも実際にENTERを押す頃にはファイルの取得・デコードがとっくに終わっている。**この「先に読み込みだけ済ませておく」対策が肝心で、これがないと、ENTERタップの瞬間に初めて`play()`するとデコードが間に合わず、潜り込み演出が終わる頃にタイトル曲がようやく聞こえ始めて手続き的BGMと二重に鳴ってしまう不具合が起きる。** ENTERタップ時にも(自動再生自体が拒否されていた場合の保険として)改めて`play()`を試みるフォールバックがある。環境によっては「ミュートでの自動再生」すら拒否されて`titleBgm`が`paused`のまま止まることがあり、その場合は最初のユーザー操作でミュートを解除するだけでは音が出ない。そのため、`document`の`pointerdown`/`keydown`で発火する最初のユーザー操作のハンドラでも、`paused`なら`play()`を再試行する(ENTERタップ時のフォールバックと同じロジック)。これにより「ENTERタップだけが特別扱いされて、それ以外の最初の操作では鳴らない」という偏りをなくしている(ブラウザの自動再生制限自体は回避できないため、ユーザーが何の操作もしなければENTERタップまで音は鳴らない)。**この`pointerdown`/`keydown`監視に、実機スマホで「タイトルBGMがゲームプレイ中も流れっぱなしになる(PWAをバックグラウンドに回しても止まらない)」不具合があった(2026-07-29修正)**: 原因は、`pointerdown`/`keydown`それぞれに個別に`{once: true}`を付けていたため、片方(例: ENTERタップの`pointerdown`)が発火して自己解除された後も、もう片方(`keydown`)のリスナーが`document`に残り続けていたこと。TERMINALはコマンド入力のたびに`keydown`が発生するゲームのため、ゲームプレイ中の最初のキー入力でこの残留リスナーが誤発火し、`fadeOutAudio`で一時停止済みのはずの`titleBgm`を`play()`し直してしまっていた。修正: どちらか一方が発火した瞬間に両方のリスナーを明示的に解除するようにし、念のためENTERクリック時のハンドラでも同じ解除処理を呼ぶ(`setupTitleScreen`の`removeUnmuteListeners`)。
- **切り替えのタイミング**: ENTERタップを合図に、タイトルmp3のミュート解除と`BgmEngine.start()`(無音のままAudioContextだけ起動)を同時に行う。「潜り込む」演出の暗転(fading、600ms)にあわせてタイトルmp3をフェードアウトしつつ`BgmEngine.reveal()`でゲームプレイBGMをフェードインし、クロスフェードでゲームプレイへつなぐ。**先に(無音のまま)AudioContextを起動しておくのがポイント**で、これにより実際に音を出す(reveal)タイミングが最初のユーザー操作から数秒離れていても、ブラウザの自動再生制限に阻まれず確実に鳴らせる。
- 画面右上に常設のミュート切替ボタン(`#bgm-toggle`、🔊/🔇)があり、タイトル/デスクトップ/MAIL/TERMINAL等どの画面の上にも`position: fixed`で浮かぶ(ゲームプレイBGM側のミュート切替。タイトル画面のmp3自体は演出上フェードアウトするのみ)。BGM開始と同時に表示され、以後いつでも音量を切れる。ゲームプレイ画面ではapp-headerのウィンドウ操作ボタンと重ならないよう、位置を下にずらしている。
- ゲームプレイBGMはタブがバックグラウンドになると自動的に一時停止し、復帰すると再開する(`visibilitychange`、`MatrixRain`の一時停止処理と同じ考え方)。
- 曲調・ミックスの好みが分かれる部分のため、聴いてみてのフィードバック・差し替え・拡張(複数曲のシーン別切り替え等)を歓迎する。

## モバイル対応

- 画面下部に入力欄とショートカットボタン（Tab補完 / Ctrl+C / ls / cd / cat / grep / nmap / ssh / sudo -l / submit / clear）を固定配置
- **TERMINAL/防御コンソールを開いた直後は入力欄にフォーカスを当てない**(`Terminal.start`/`DefenseConsole.start`ではフォーカスしない、`showView`でも同様)。開いた瞬間にソフトキーボードがせり上がって画面が見づらくなるのを避けるため、実際にタップした時だけフォーカスする。ミッション0のy/nチュートリアル選択のように、開いた直後に`requestLine`(パスワード入力等)が走るケースも同様に扱えるよう、`Terminal.readLine`に`focusOnOpen`引数を用意している
- 画面のどこをタップしても入力欄にフォーカスが移動(ただしパーツ選択モード中は入力欄がdisabledのため対象外)
- `window.visualViewport` を利用し、ソフトウェアキーボード表示時にレイアウトが崩れないよう高さを動的調整(`--app-height`)
- **`#app` を `position: fixed` にして、モバイルブラウザの「フォーカスした入力欄が見えるようにページを自動スクロール(パン)する」挙動によってアプリ全体が画面外に押し出される問題を防いでいる。** これにより、コマンドビルダーの自由入力欄(検索パターン・対象ファイルなど、画面内の様々な位置にネストされた入力欄)にフォーカスしても、入力欄をターミナルから切り離して個別に固定するような特別扱いをせずに済んでいる(通常のスクロール可能領域として自然に追従する)
- **`#app` は `visualViewport.offsetTop` ぶんだけ縦方向に`translateY`する**(`--viewport-offset-top`)。iOS Safari等、入力欄フォーカス時に`visualViewport`自体を下へパン(スクロール)する端末では、`position: fixed`だけではレイアウトビューポート基準のままズレが残り、アプリ全体(ターミナル含む)が画面上端の外へ押し出されて消えてしまう問題があった。`#app`の高さ(`--app-height`)・位置を常に「実際に見えている領域(visualViewport)」へ追従させることでこれを解消している
- **手打ちモードの入力欄は、ソフトキーボードが実際に開いている間だけその直上に固定表示する**(`<html class="keyboard-open">`。キーボードが閉じている間は通常のレイアウトのまま)。`#app`に`transform`を持たせたことで、この入力欄(`position: fixed`)の基準(containing block)は実ウィンドウではなく`#app`の矩形になる。`#app`の矩形は常にvisualViewportと一致しているため、単純に`bottom: 0`とするだけで常にキーボード直上(＝見えている領域の下端)にぴったり固定できる
- **ソフトキーボード表示中は、ショートカットボタン行(TAB/CTRL+C/ls/cd/cat/grep等)と「手打ち/パーツ選択」切り替えボタンを非表示にする(2026-07-28新設)**: スマホ実機で確認したところ、キーボード表示中はこの2つの帯がターミナル出力画面(`#screen`)の表示行数を大きく圧迫し、数行しか読めなくなる問題があった。手打ちで直接入力中はどちらの出番もほぼないため、`html.keyboard-open`の間だけ`#shortcuts`を隠して`#screen`の表示領域を確保し、あわせて`.terminal-overlay`の余白も切り詰める。**「手打ち/パーツ選択」切り替えボタンは、手打ちモード中(`.window-stack`に`--split`が付いていない時)だけ隠す**——パーツ選択モードではCOMMAND BUILDERの自由入力欄にフォーカスしてもソフトキーボードが開きうるが、その状態でこのボタンを隠すと「手打ちへ戻る」唯一の導線を失ってしまうため(`html.keyboard-open .window-stack:not(.window-stack--split) + .mode-toggle`)。キーボードを閉じれば元通り表示される。なお `assistanceMode = independent`(ショック後)では切り替えバー自体を `el.hidden` で常時隠しているため、このルールは guided のときだけ意味を持つ。
- **スペースキー2回押しでTab補完(2026-07-28新設)**: 上記でショートカット行(TABボタン含む)を隠した結果、スマホの仮想キーボードには物理Tabキーが無いためTab補完の手段が失われる問題があった。iOSの「スペース2回→句点」変換と同じ操作感で、**末尾がスペースの状態でもう一度スペースを押すと、その2個目のスペースを取り消してTab補完を実行する**(`Terminal.onKeyDown`、`Terminal.isMobileViewport`で`@media (max-width: 700px)`と同じ幅だけに限定。デスクトップは物理Tabキーが使えるため対象外)。専用ボタンを増やさずに済む。
- **画面遷移時に(表示上は消えている)入力欄へフォーカスが飛ばないよう、各オーバーレイのクリックハンドラを統一してある(2026-07-27)**: `terminalOverlay`/`defenseOverlay`/`trainingOverlay`は「外側タップで一覧へ戻る、内側タップでコンソールへフォーカスを戻す」という共通ロジックを持つが、内部の「閉じる/退出/戻る」ボタンをタップした際にクリックが親のオーバーレイへバブリングし、遷移直後に非表示の入力欄へ`focus()`が呼ばれる経路が複数箇所にあった(モバイルでソフトキーボードが意図せず開き直る不具合の原因)。該当ボタン(`terminalCloseBtn`/`trainingCloseBtn`/`defenseRetireBtn`/防御パートの退出・リトライボタン/TrainingConsoleの「一覧に戻る」ボタン)に`stopPropagation`を追加して解消した。
- **タブ補完・ショートカットボタンのフォーカス漏れを修正(2026-07-28)**: 2つの不具合があった。①パスワード入力中(`Terminal.maskedInput`)にTabキーを押すと、補完自体は意図的に無効化される仕様だが`preventDefault()`を呼んでいなかったため、ブラウザ標準の「Tabで次のフォーカス可能要素へ移動」が働き、下のショートカットボタン列(TAB/CTRL+C/LS/…)にフォーカスが飛んでしまっていた。②ショートカットバー(`src/ui/shortcutBar.ts`)のTAB/CTRL+Cボタンはクリックすると(ネイティブな挙動で)ボタン自身にフォーカスが移るが、`Terminal.simulateTab`/`Terminal.interrupt`はその後に入力欄へフォーカスを戻す処理を欠いていた(`insertText`経由の他のボタンは戻していた)。両方とも入力欄へ確実にフォーカスが戻るよう修正した。
- **【見送り】折り返し2行目を実機同様プロンプト直下から始める表示(2026-07-28検討)**: `text-indent`で入力欄(`<textarea>`)の1行目だけプロンプト分を字下げする案を試したが、`text-indent`は`<textarea>`の内部レイアウトには「1行目だけ」効かせられず、全ての折り返し行が均等にインデントされてしまうことが判明(textareaは独自の行レイアウトを持つreplaced element扱いのため)。正しく実現するには、プロンプト+入力値を表示専用のミラーdivとして描画し実textareaを透明化する「ゴースト入力」方式への作り替えが必要だが、これはキャレット位置の手動同期・IME・モバイルキーボード対応(`html.keyboard-open`等、既存のフォーカス制御)を一から作り直す規模になるため見送った。現状はプロンプトの右に入力欄が続く従来レイアウトのまま(`src/style.css`にコメントで経緯を記録)。実施するかはユーザー判断待ち。
- PWAとして `manifest.json` の `standalone` / `portrait` 設定でホーム画面から全画面起動可能

## 状態管理

- **`GameState`(`src/state/gameState.ts`)**: 1プレイ分(Current Run)の動的状態を集約する。NEW GAMEでリセットされる。`CommandContext.gameState`経由でストーリーのコマンド実装から参照・更新できる(TRAININGモードはストーリーと独立のため対象外)。`version` は 2(2026-09-06、Phase 2で設計資料v2の状態へ移行。非互換セーブは新規扱いで作り直す)。
  - **v2の状態(`docs/10`)**: `assistanceMode`(guided / independent、入力支援。Phase 3でUI配線済み。下記「入力方式」参照)、`routeLock`(none / normal / successor / true / contractor)、`trueEvidence`(True Endの4知識条件。Phase 4で`observeEvidence`から配線済み。上記「True Endの証拠観測」)、`successorTrace`(Successorの必須Trace、Phase 5)、`garethChainStatus` + `garethConsecutiveSkips`(Gareth chain、遷移はPhase 5)。到達エンディングは `resolveEnding()` が `routeLock` / `garethChainStatus` から判定する(旧 `isTrueEndReachable()` は撤去)。
  - **検知ゲージ(`detectionGauge`)**: フェーズ2.5(2026-07-28)実装済み(詳細は上記「検知ゲージ」)。Phase 2で旧 `advancedPlayerFlags`(quietApproach 等)は撤去した。
  - **撤去した旧フラグ(Phase 2、2026-09-06)**: `AdvancedPlayerFlags`(exploredOptional / coveredTracks / quietApproach / demonstratedQuietApproach)、`EndingFlags`(trueEndKeyItemObtained / badEndTriggered)、`BaitChainProgress`。いずれも旧True End判定・旧「バッドエンド」判定のためのもので、v2では Evidence Observation / Gareth状態機械 に置き換わる(`docs/10`「Old True End stateは廃止対象」)。隠しファイル `cat` のフック(`applyCatDiscovery`、`src/commands/basic.ts`)は **Phase 4 でフックごと撤去**し、内容ベースの `observeEvidence()`(`ctx.printContent` 経由)へ置き換えた。
  - `MissionManager`・`BankManager`・`ChatManager`・`TrainingManager` は `GameState` には含めないまま、それぞれ **実行時の差分だけ**を書き出す `snapshot*()` / 戻す `restore*()` を持つ(`docs/15` item 11)。静的な定義(briefing / mail / drill 本文)は保存しないので、コンテンツ側の変更は古いセーブへそのまま反映される。`NewsManager` は可変状態を持たないので対象外。
- **`SaveManager`(`src/state/saveManager.ts`、2026-09-07新設、`docs/15` §11 item 11)**: オートセーブ / ロード / 周回。
  - **オートセーブ1枠**(`localStorage["lokis-gambit:save"]`)。画面遷移・ミッション完了のたびに 500ms デバウンスで書き込み、`beforeunload` / `visibilitychange`(hidden)で即フラッシュ。手動セーブ UI は無い。
  - `load()` は `GameState` + `session.baseVfs`(`VirtualFileSystem.replaceState`)+ 各マネージャの `restore*()` へ流し込む。各 `restore*()` は `markCompleted` / `addMessage` 等の**イベント発火経路を通らず直接代入**するため、復元時に過去ミッションの Mission Clear 演出・Insight 通知・CHAT トーストは再生されない(**restore-safe**、`docs/15` §12)。壊れている / バージョン不一致 / セーブ無しなら `false` を返し、呼び出し元は新規開始する(`docs/11`)。
  - **MetaProgress は保存だけ**(`localStorage["lokis-gambit:meta"]`、別キー = NEW GAME でも残る)。エンディング到達時に `appendRun(RunSummary)` で1周ぶんの要約(ending / playerName / True・Successor の発見)を積む。archive 表現への反映は後続 item。
- **`MetaProgress`(`src/state/metaProgress.ts`)**: 周回をまたいで残る情報(`docs/06`)。`GameState` と分離。`SaveManager` が `META_KEY` で永続化する。
- **`VirtualFileSystem.toJSON`/`fromJSON`/`replaceState`(`src/fs/vfs.ts`)**: プレイヤーの改変を含め VFS 全体と cwd を直列化・復元できる。`replaceState` は参照を差し替えられない `session.baseVfs` の中身だけ入れ替える。

## テストモード(隠しコマンド、2026-07-29新設)

プレイテストのたびに序盤ミッションから積み直す手間を省くための、開発者向けの隠しコマンド。

- タイトル画面が表示されている間にキーボードで**「teston」**と打つと(専用の入力欄は設けない。画面のどこかにフォーカスがある状態でそのまま打鍵するだけでよい)、MAILの受信トレイゲーティング(`Mission.requiresMissionId`)を無視して**全ミッションのメールが最初から受信トレイに並ぶ**テストモードが起動する(`MailView`が都度参照するクロージャ経由で判定、`main.ts`)。前提ミッションの完了状態そのものは変更しないため、各ミッションは通常どおり「▶ ミッション開始」から個別に受諾・攻略する形になる(自動クリアはしない)。裏バイト・Nadia の依頼・ボス訓練を含め、任意のミッションへ直接アクセスして検証できる。
- 起動が成功したことを示す専用のUI・文言は表示しない(「隠しコマンド」の性質を保つため)が、**タイトルの文字が赤く染まる**ことで(`.title-heading--test-mode`)成功したかどうかだけ分かるようにしてある(2026-07-29、「隠しコマンドが成功したか分かりづらい」というフィードバックへの対応)。開発者向けにブラウザのコンソールにも`[test mode] all missions unlocked`とログを出す。
- ENTERを押してタイトル画面を離れた後は、以後「teston」と打っても何も起きない(タイトル画面表示中のみキー入力を監視し、ENTER押下時にリスナーを解除する)。
- **`window.__routeDebug`**(teston 起動時のみ設定、`main.ts`): AEGIS Final の `trace` / `probe` / `stage` / `connect` とエンディング分岐をプレイテストするための、ブラウザコンソール用のフック。`__routeDebug.fillTrueEvidence()` で `trueEvidence` 4条件を、`__routeDebug.fillSuccessorTrace()` で `successorTrace` の3観測点を一括で立てる。`__routeDebug.gameState` で現在の `GameState` を直接読める。本編プレイ(teston なし)には一切露出しない。

## 開発ルール

`CLAUDE.md` を参照。機能・挙動の変更時はこのREADMEも同じコミットで更新すること。
