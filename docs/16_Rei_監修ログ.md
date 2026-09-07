# Rei 監修ログ

> この文書は Source of Truth ではない。
> 現在仕様は `docs/00_README_設計資料の読み方.md` が指定する設計資料、Character Bible、`docs/15_実装ロードマップ.md` を優先する。
> 目的は、ユーザー + Rei の直接監修で「どこを、なぜ直したか」を実装担当へ残し、旧文面へ巻き戻さないこと。

## 2026-09-07 監修の主目的

コード整理そのものより、以下を最優先で確認する。

1. セリフ回しが Character Bible と、ユーザー + Rei の会話で固めた人物像に合っているか。
2. 事件・日常・沈黙・仕事の進行順が、作品の低温で静かなテンポに合っているか。
3. NPC が設定・伏線・正解をプレイヤーより先に説明していないか。
4. 主人公への過剰な称賛や「特別な存在」アピールを連打していないか。
5. MAIL / briefing / CHAT / Insight の役割が混ざっていないか。
6. 本筋と無関係な生活や世界が残り、「作者がすべてを配置した」感を弱められているか。

判断時の問い:

- 「この人、本当にこの言い方をするか？」
- 「ゲーム進行がなくても、この人物はこの文面を送るか？」
- 「これはNPCが説明すべきことか、それともプレイヤーが気づくべきことか？」
- 「ここで事件を続けるより、普通の時間を一度挟んだ方が世界に見えないか？」

## これまでの直接監修

- Jack Openingを正式な日常CHATへ変更。
- MayaのMAILをチュートリアル講師型から実務担当者型へ変更。
- Nadiaの自己紹介・思想説明を削り、対象/事実から入る短い会話へ変更。
- Owenの捜査哲学説明を削り、質問の仕方で人物像を出す方向へ変更。
- Ch5でNPCが危険度を説明する台詞を削り、観測事実からプレイヤーが繋ぐ構成へ変更。
- flavor mail / NEWSを整理し、本筋と無関係な生活・地域・娯楽・雑事を増加。
- Garethを旧Meridianの「怪しい依頼人」ではなく、独立したbrokerとして正式化する移行を開始。

## 監修: Ch2 M04

`src/missions/chapter2.ts` のM04 EXPOSED REPOSITORYを再確認。

MAILとMayaのsuccess CHATは現在の人物像に概ね合っているため維持。
一方、submit失敗時のsystem文に `惜しい:` / `不正解:` が残っており、作品全体の静かな業務UIから浮いていたため撤去した。

変更後は「採点」ではなく、報告値を受け付けたシステムが次に確認すべき事実を返す形にする。

この原則はM04だけの例外ではない。旧 `missionManager.ts` に残る `正解！` / `不正解:` / `CLEAR` / `評価:` 等も、対象unitを現行仕様へ移す際に同様に整理する。

## 監修: Ch2 / Gareth 正式パス

`src/missions/chapter2.ts` を、M04だけのモジュールから Ch2 現行版へ拡張した。

### M06 PRIVILEGE

旧 `差出人不明 / handler@shadow-net.onion` 依頼をプレイヤー可視進行から撤退させ、Maya / ARGUS の正規案件として再構成した。

Mayaは攻略手順を長く説明せず、

- 検証環境であること
- sudo設定の確認であること
- root到達まで再現してよいこと
- それ以外の変更は不要であること

だけをMAILで伝える。`sudo -l` 等の攻略はbriefing側へ置く。

これにより、Maya本編とGarethの誘惑を同じ人物/勢力から来る仕事として混線させない。

### Gareth G01〜G04

旧Meridianの「褒めて次へ誘導する依頼人」文体を廃止した。

Garethの評価は、台詞ではなく以下で見せる。

- 次の仕事が来る
- 報酬額が上がる
- 前回得た情報を当然のように次で使わせる
- 説明が少しずつ短くなる

#### G01

公開情報の整理。侵入不要。仕事として普通に成立する。
異常なのは短時間仕事に対する £650 の報酬だけ。

初回から「危ない仕事」「裏社会」を匂わせすぎない。

#### G02

外部公開範囲の確認。
Garethは authorization を丁寧に説明しなくなるが、まだ外から見るだけなので建前は成立する。

success CHAT は `/vpn-portal。了解。` のように短く、主人公を褒めない。

#### G03

前案件で得た材料を使い、古いアカウントへアクセスする。
ここでプレイヤー側が「これは普通の診断ではない」と感じられる。

Gareth自身は犯罪性を説明しないし、免罪符も与えない。

#### G04

得た認証情報を別ホストへの足場として使う。
GarethのMAILはさらに短くなる。

`変更は要らない` とscopeだけ限定するが、「正規の依頼だから安全」とは言わない。
プレイヤーが自分で境界越えを認識できる状態を作る。

### トーン上の重要点

Garethに以下を言わせない方向へ変更した。

- 「さすがです」
- 「想定より早い」
- 「ここまで来てもらえるとは思っていなかった」
- 「前回の仕事ぶりを見込んで」

Garethは主人公を成長させる教師でも、悪へ誘う案内役でもない。
使える相手に、次の取引を置くだけ。

プレイヤーが境界を越えたことをGarethが説明するのではなく、**仕事同士の接続そのもの**からプレイヤーが気づく構成を優先する。

## 実装移行の状態

現行のプレイヤー可視Ch2は `src/missions/chapter2.ts` の以下を正とする。

- M04 EXPOSED REPOSITORY
- G01 EASY MONEY
- M06 PRIVILEGE
- G02
- G03
- G04

旧 `missionManager.ts` 内の `handler@shadow-net.onion` / `@meridian-research.biz` ブロック
(旧 `privilege-escalation` 重複 + `gig-osint-intake`〜`gig-final-handoff`)は
**2026-09-07 に物理削除済み**。プレイヤー可視面の除外フィルタ(`mailView.ts` / `mission.ts` の
`isRetiredLegacyMission`)と互換ID重複排除も一緒に撤去した。テスト(`missionChain` /
`missionGraph` / `mission`)と README も現行 ID へ同期済み。詳細は
`docs/15_実装ロードマップ.md` §6「runtime移行状態」。

## ルート安全柵

CONTRACTOR lock は `final_offer` を経たG_KEY完遂時のみ許可する。
G01〜G04完遂は `active` までであり、Ch2内でCONTRACTORへ確定しない。

## 次の監修対象

Ch2移行の残りを優先する。

- K01 CLEAN TRACE の旧「巷でLokiと呼ばれる腕利き」説明を、観測事実中心へ低温化する。
- persistence-check のMAIL/CHATをMaya/ARGUS側の実務文面へ寄せるか再確認する。
- ~~`missionManager.ts` 旧handler/Meridianブロックの物理撤去とテスト同期。~~(2026-09-07 完了)
- G_KEYはCh7/AEGIS Final直前にのみ新規実装し、G04から直接繋がない。

その後、Ch6以降も同じ順序で「セリフ/進行監修 → コード → docs同期」を行う。

## 完了報告メール方式(2026-09-07)

通常案件の完了フローを「技術条件を満たした瞬間に即クリア」から
「固定文面の完了報告メールを MAIL から送信した時点で正式完了」へ変更した(`docs/15` §1.6)。

なぜ:

- 「正解した瞬間に CLEAR」というゲーム的な採点感を弱める。
- 「誰かから仕事を受けて調査し、結果を返している」世界の感触を優先する。
  技術条件達成はあくまで作業の完了で、案件が終わるのは相手に報告してからである。

監修上の注意(実装時に守ったこと):

- 完了報告メールはミッション側の固定文面(`Mission.completionReport`)。プレイヤーは
  内容を確認して「送信」するだけで、自由作文 UI にはしない。
- 報告本文は「正解発表」ではなく担当者への簡潔な報告として書く。文末は `- {name}`
  (プレイヤーの識別名。空なら中立の「外部協力者」)。
- 依頼者ごとに文面のトーンを変える。Maya / ARGUS は実務的で少し丁寧、Gareth は短く事務的
  (褒め言葉のやり取りをしない。評価は「次の仕事が来る」「報酬が上がる」「説明が短くなる」で
  表現する。`docs/13`)。Owen / Nadia の受け取り方はそれぞれの人物像に合わせる。
- 技術条件達成時の TERMINAL 表示は業務 UI 寄り(「調査結果を記録した…」「report ready」)。
  `正解！` / `MISSION CLEAR` / `評価:` は増やさない。正式完了時のオーバーレイは既存方針どおり
  `REPORT ACCEPTED` / `CASE CLOSED` / `CONTAINED`。
- immediate のまま残すのは防御戦・K04・AEGIS Final(メール報告を挟むと演出上不自然なもの)。

まだ仮:

- M04 / M06 / G01〜G04 / G_KEY 以外の `completionReport` は未執筆で、`buildCompletionReport` が
  依頼者宛に finding から合成する(宛先・件名は正しいが本文は最小限)。人物ごとの受け取り方に
  合わせた本文の執筆はトーン監修で行う。

## 構造修正パス(2026-09-07)

セリフ・独白・Ending 文面・MAIL/CHAT 本文は変更していない。以下は構造のみ:

- TRUE Final の `probe` / `stage` を状態・事実だけの出力へ(手順の説明をやめた)。
  TRUE 専用コマンドは知識(`trueEvidence` 4条件)が揃うまで一覧に出さない。
- G_KEY の前金を「メールを開いた時点」で入る仕様へ(受注ではない。route lock しない)。
- Ending 演出に `presentation: "card" | "terminal"` を追加。TRUE は素ターミナルへ落ちて
  `$ whoami█` で止まる構造にした(文面は仮)。専用 Ending renderer を後で差し込める。
- MetaProgress の仮値(`majorActionChoices.gareth`)を撤去。周回 RESIDUAL の情報量を1語へ抑制。

**Ending / CONTRACTOR 独白 / TRUE ターミナルの文面、Owen・Maya の success CHAT のトーンは
すべて Hiro + Rei 監修待ち**。文面候補: `src/ui/endingOverlay.ts`(`ENDING_SCRIPTS`)、
`src/missions/chapter6.ts`、`src/missions/chapter7.ts`、`src/missions/chapter4.ts`(C02/K03 の Owen CHAT)、
`src/missions/missionManager.ts`(repeat-offender / persistence-check の依頼メール本文)。
