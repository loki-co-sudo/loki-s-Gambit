# Gareth / CONTRACTOR Route

## 役割
Lokiの盤面から降り、別の人生を選ぶ分岐。
破滅型BAD ENDにはしない。物質的には成功しているが、明確に倫理的な一線を越えた後味を残す。
`CONTRACTOR` は有力なworking titleで、正式名称は未確定。

## Garethの基本姿勢
Garethは主人公を誘惑し、利用する。
撤退を勧めない。
脅迫より:
- 高額報酬
- 「仕事」「アクセス」「回収」等の婉曲表現
- 以前もやったという合理化
- 家賃/借金等の弱み
- 主人公の技術への評価
を使う。

「俺は仕事を紹介しただけ」と言える立場を保つ。

## 仕事チェーン
Gareth final key missionは、Garethの指定案件を継続してクリアしてきたプレイヤーにのみ発生する。
単純な好感度/件数ポイントではなく、重要案件の完遂履歴で判定。

正式形:

`G01 -> G02 -> G03 -> G04 -> G_KEY`

案件を完遂すると `garethConsecutiveSkips = 0`。
G01〜G04を終えても状態は `active` のままで、CONTRACTORにはならない。

## 2回連続スルー
どの段階でも、Garethの案件を2回連続でスルーするとGareth chainを閉じる。

1回目スルー:
Garethから一度だけ再度の誘惑。報酬上乗せ等は可。
「嫌なら降りろ」とは言わない。

2回目もスルー:
`arrest_pending`
数ミッション後にサイバー犯罪仲介グループ摘発NEWS。
その後GarethはOFFLINEとなり連絡が途絶える。
Owenが後からVaneについて触れることは可能。

「スルー」はメールを閉じた瞬間ではなく、次のメイン進行等の明確なcheckpointを越えた時点で判定する。
後で受けるつもりだったプレイヤーを誤判定しない。

`arrest_pending` / `arrested` からfinal offerへ戻さない。

## Final Key Mission 発生
AEGIS Final直前。
G01〜G04等の必須Gareth chainを完遂している場合のみ発生する。

実装状態は、Ch7の正式条件を満たした時点で

`active -> final_offer`

へ遷移させる。コード上は `openGarethFinalOffer()` を使用する。

Garethからメール:
「面白い仕事が入った。お前にしか頼めそうにない。詳細は添付を見ろ。」

### 前金演出
メール開封をトリガーに、まだ受注していないのにBANKへ巨額前金が入る。

例:
BANK
入金を確認しました
+ £8,000.00

通常案件と桁を変える。
例:
TOTAL CONTRACT £24,000
ADVANCE £8,000
BALANCEを一気に増やし、ゲーム序盤の家賃不安との対比を作る。

返金ボタンを用意しない。
前金は心理的負債であり、メール開封/入金はroute lockではない。

会話例:
主人公: 「まだ受けるとは言ってない」
Gareth: 「知ってる。」

「知ってる」は尊重ではなく、受けると見込んでいる余裕。

## Route Lock
以下では確定しない:
- mail opened
- advance paid
- mission accepted
- mission in progress
- G01〜G04 completed

**`final_offer` 状態で G_KEY completed の瞬間だけ CONTRACTOR route lock。**

実装上も `lockContractor()` は `garethChainStatus === "final_offer"` のときだけ成功する。
旧Meridian chainや旧 `gig-final-handoff` から直接呼ばれても no-op とする。

途中で止めればAEGIS側へ戻れる。

## Mission内容
最終案件では、途中からプレイヤー自身が「これは正規のセキュリティ調査ではない」と明確に理解できること。
ただし殺人・大規模破壊のような極端な悪事にはしない。
金銭目的の不正アクセス/情報窃取等、現実的なサイバー犯罪への加担が適切。

Garethは犯罪性を言葉で薄めるが、プレイヤーに無知の免罪符は与えない。
最後の目的を自分で完遂した事実を残す。

## Ending
残金が振り込まれ、BANK残高は開始時とは比較にならない。
Jackは「最近羽振りいいな」等、表層の成功を見る。
Gareth:
「次の仕事だ。送ったIPを確認しろ。今回は調査じゃない。」
主人公は既に組織/ネットワークの一員として扱われる。

Mayaとの対比:
序盤 Maya「調査だけでお願いします。変更操作はしないでください。」
Endingでは主人公が報酬を得て他人のシステムへ侵入する側にいる。

## P960 archiveとの関係
例:
final_behavior: completed_gareth_contract
abandoned_primary_scenario: true
external_influence: HIGH
autonomy: CONFIRMED
ethical_divergence: HIGH
status: ARCHIVED

PROJECT 960は「自律 = 善」とは定義しない。
強い外部誘惑下の選択を自律と呼べるか、という不快な問いを残す。
