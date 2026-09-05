# ルート状態遷移とGameState仕様

## Current Run と Meta
`GameState`: NEW GAMEでリセット。
`MetaProgress`: ゲームデータ削除まで保持。

## 推奨主要状態
```ts
type AssistanceMode = 'guided' | 'independent';

type RouteLock =
  | 'none'
  | 'normal'
  | 'successor'
  | 'true'
  | 'contractor';

interface TrueEvidence {
  residual: boolean;
  control: boolean;
  bridge: boolean;
  window: boolean;
}

interface SuccessorTrace {
  fingerprint: boolean;
  infrastructure: boolean;
  timingPattern: boolean;
  liveTraceResolved: boolean;
}

type GarethChainStatus =
  | 'inactive'
  | 'active'
  | 'arrest_pending'
  | 'arrested'
  | 'final_offer'
  | 'contractor';
```

## Final優先
- Gareth final key missionをクリア済み → CONTRACTOR。AEGIS Finalへ進まない。
- AEGIS Final中:
  - `CONNECT -> HOST` 成功 → TRUE。最優先で確定。
  - Loki physical traceを完成し、その選択を完遂 → SUCCESSOR。
  - Loki sessionをBLOCKしてAEGISを救う → NORMAL。

TRACE開始だけではSuccessor lockしない。
True条件を知っていてもBLOCKすればNormal。
知識 != 選択。

## Old True End stateは廃止対象
現行コードの以下を新True判定に流用しない:
- `trueEndKeyItemObtained`
- `coveredTracks`
- `quietApproach`
- `exploredOptional`
- `demonstratedQuietApproach`
- それらを使う `isTrueEndReachable()`

旧値はmigration互換のため一時保持しても、新ルート判定には使わない。

## Shock
`shockOccurred` は物語イベントとして残してよい。
入力支援は `assistanceMode` で管理し、Shockそのものを「manual typing lock」にしない。

## Evidence Observation
True flagはcommand名ではなく「evidence idの内容が表示された」イベントで判定する。
例:
`observeEvidence('p960.control.pause-log')`
これによりcat以外のviewerにも対応可能。

## Gareth
詳細は13参照。
`garethConsecutiveSkips` は累積ではなく連続回数。
案件クリアで0へ戻す。
