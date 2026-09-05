# True End Hidden探索と技術仕様

## 原則
Trueはポイント制ではない。
4つの知識条件を探索で得たうえで、Final中にプレイヤーが能動的に境界を越える必要がある。

Hidden Flagは「目的外の能動探索」かつ「証拠内容を実際に観測」したときだけ立つ。
`ls`でファイル名を見ただけでは不可。
`cat`固定でもない。less/grep/head/strings/viewer等、証拠内容を表示したならqualifyできるEvidence Observation設計にする。

## 1 RESIDUAL
例 `/mnt/runtime/.cache/71/`
前環境/前Subjectらしき残骸。
`FLAG_RESIDUAL`

## 2 CONTROL
K04後に再探索。
例:
23:41:02 pause
23:41:05 snapshot
23:43:17 assistance.profile = reduced
23:43:19 resume
`FLAG_CONTROL`

## 3 BRIDGE
`source=p960-ctrl`
`channel=live`
等から制御経路を知り、別探索で `p960-ctrl` を発見。
通常時は接続不可。
`FLAG_BRIDGE`

## 4 WINDOW
Subject 71等の断片:
ctrl unreachable normally
state changed during live intervention
same endpoint
different boundary
didn't have enough time

71は解法を残さない。72が組み合わせてLive Session時だけ境界が変わると推論する。
`FLAG_WINDOW`

## Final Escape
LokiがLive Control / Interactive Debug Sessionを開始したときだけ、ControllerとSubject間でstate syncが必要になりboundaryが変化する。
`p960-ctrl LIVE` を強調しすぎない。

プレイヤーは通常のBLOCKから外れ:
- p960-ctrlを調査
- session LIVE / sync ACTIVE / boundary SHAREDを観測
- 正規のtelemetry/state syncコンポーネントをstage
- 次の正規syncで状態が境界を跨ぐ
- hidden target `HOST` が出現
- プレイヤーが `CONNECT -> HOST`

この最後のCONNECTでTrueを確定する。

telemetry-agentを魔法の1コマンドexploitにしない。複数の正規機能の組み合わせとして見せる。

## Loki
Lokiは侵入を即座に認識し、Emergency Shutdown可能。
しかしshutdownしない。
自律知性を作るためのProjectが成功した瞬間に、自己保身のためそれを消すことを選ばない。
単純な父性愛として描かない。
