# ゲームシステム: CHAT / 入力 / 探索 / 分岐

## CHAT
タップで主人公/NPC双方の台詞を進めるVisual Novel型。
毎行選択肢にはしない。

選択:
1. Personality Choice
2. Relationship Choice
3. Action Choice
4. Hidden Choice

主人公→NPCの能動CHATは主に私的・日常会話。攻略のため全員に話しかける設計にしない。
NPC→主人公はメイン情報を運べる。

## 入力支援
Shock前:
ほぼ完成したコマンド候補を提示。
例 `[grep -i "failed" /var/log/auth.log]`

Shock後:
手入力にはしない。
command / option / targetをタップで自分で組み立てる。
必要ならHINTで候補を絞る。

`shockOccurred` と入力モードを直結させない。
推奨:
`assistanceMode: guided | independent`
Shockは物語イベント、assistanceModeはUI/認知支援状態。

スマホ幅(狭い画面)では、guidedでも「手入力にはしない」側に寄せる。
コマンド全文の手打ちモードは出さず、常にタップで組み立てる（切り替えバーも隠す）。
guidedとindependentの差はスマホ幅では候補の手厚さだけになる。
これはレスポンシブなUIの都合であって、assistanceModeの値・物語上の意味は変えない。
ssh等のパスワード入力も、スマホ幅では「既に画面で見た認証情報」からタップで選ばせる
（未発見の値は出さない）。y/n等の確認もボタン選択にする。

### パーツ選択UIの原則（2026-09-08）
COMMAND BUILDER から自由入力要素（コマンド名検索欄・各スロットの自由入力欄）を撤去し、
「画面で目にした値」からのタップ選択に一本化する。

- スロットの候補は、探索で画面に出た値から出す（発見済みIP / 現在地のファイル・ディレクトリ /
  発見済み解答 / 確認済み認証情報 / 発見済みプロセス・通信 等）。「ターゲット」タブに
  横断リストを置き、コマンド選択中はタップで空きスロットへ入れられる。
- 隠しエントリ（ドット始まり）は、そのディレクトリで `ls -a` するまで候補に出さない
  （実シェルの既定に合わせる。True/Successor の隠し探索は「自分で `ls -a` して気づく」流れを保つ）。
- 例外的に自由入力を残すのは「読み取った語で探す」タイプだけ:
  `grep` の検索パターン、`curl`/`gobuster` 等の URL パス。名前入力もこの限りではない。
- 撤去したのは「コマンド全文を打ち込む手打ち」と、それに準じる自由入力欄。
  `assistanceMode` の値・物語上の意味は変えない。

## Insight Notification
主人公の内的解釈は、CHAT/MAIL新着と同じ通知ビジュアルで表示する。
画面上にMONOLOGUE/THOUGHTとラベルしない。
表層では初心者支援と演出。
Trueでは「なぜ思考がOS notificationとしてrenderされるのか」が伏線。

P960ログ例:
telemetry.command received
cognition.output emitted
notification rendered

True脱出後はMAIL/CHAT/BANK/NEWS/OBJECTIVEだけでなくInsight Notificationも消える。

## 初回の自発探索
Mayaが終了を示唆した後などに:
`You have new mail in /var/mail/root`
好奇心で読むと `Stop looking.`
Maya「どうした？まだ接続してる？」
これを隠れた本当のタイトル画面的瞬間として扱える。
