import { dir, file, VirtualFileSystem } from "./vfs";

/**
 * G_KEY(Gareth 最終案件)用のホスト partner-gw (10.0.9.5)。連携ゲートウェイ
 * (partner integration gateway)。g04-foothold で特定した制限区画 10.0.9.0/24 の中に置く。
 *
 * 教材上の点(`docs/03` Ch7 / `docs/13` / Gareth 3.13):
 * - Gareth の依頼は建前として「アクセス面の棚卸し」= 普通のペンテスト・スコープに見える。
 *   euphemism(「仕事」「アクセス」「回収」)、穏やかなほど怖い。
 * - プレイヤーは gateway.conf のサービスアカウント定義と access-matrix.md
 *   (アカウント × テナントスコープ × データ種別)を読み、テナントを跨いで顧客データを
 *   読めるトークンを持つ1つ = `svc-fedsync` を submit。
 * - デコイ: `svc-billing-ro`(billing テナント限定・読み取り専用)/ `svc-health`
 *   (集約された稼働フィードのみ、テナントデータに触れない)。
 * - **埋め込みの含み**: access-matrix のテナント一覧に `aegis-partner-pilot` が入っている
 *   = このゲートウェイは AEGIS の連携パートナー・オンボーディング試行の一部。`svc-fedsync`
 *   を渡すと AEGIS 試行データも読める。VFS では事実を1行だけ中立に書き、断罪しない。
 *   ペイロードはクリア後の Gareth CHAT「助かった。いい買い手がついてる。」だけ。
 *   プレイヤーが繋げて気づく(気づかない)ことは委ねる(3.13「自分自身も合理化している」)。
 * - このゲームに `find` / `ls -l` が無いため、定義と棚卸し表をそのまま読ませる
 *   (cat-doc-submit パターン)。攻撃手順の語は書かない。スロット符牒(G_KEY 等)も出さない。
 * - Successor 必須 Trace / Hidden の観測点は置かない。
 */

const HOME_README = `partner-gw — 連携ゲートウェイ(監査用アカウント、読み取りのみ)

- 連携設定 : /opt/integration/gateway.conf
- 権限棚卸し: /opt/integration/access-matrix.md
- 依頼メモ : /opt/integration/scope.md
`;

const SCOPE_NOTE = `# 棚卸しスコープ

このゲートウェイの「アクセス面」を確認する。
サービスアカウントのうち、テナントを跨いで顧客データを読めるスコープを持つものが
あれば1つ特定して報告する。設定変更は不要。読み取りのみ。
`;

// 連携パートナー向けの inbound API。3つのサービスアカウント。
const GATEWAY_CONF = `# gateway.conf — partner integration gateway

listen        = 0.0.0.0:8443
inbound_api   = /api/v2/federation
audit_log     = /var/log/partner-gw/audit.log

# --- service accounts ---------------------------------------------------------

[account "svc-fedsync"]
  purpose      = onboarded partner 向けの一括同期。相手を問わず同じ資格情報を使う。
  token_scope  = tenant:*            ; 全テナント
  data_classes = customer, config
  provisioned  = 2025-02  (以降レビューなし)

[account "svc-billing-ro"]
  purpose      = 請求連携
  token_scope  = tenant:billing
  data_classes = invoice (read-only)
  provisioned  = 2025-11  (四半期レビュー対象)

[account "svc-health"]
  purpose      = 稼働状況の外部公開フィード
  token_scope  = feed:health-aggregate   ; テナントデータには触れない
  data_classes = status
  provisioned  = 2026-01  (レビュー対象)
`;

// アカウント × テナントスコープ × データ種別 × レビュー状況。
const ACCESS_MATRIX = `# access-matrix — partner-gw のサービスアカウント権限棚卸し

| アカウント       | テナントスコープ        | データ種別          | レビュー         |
|-----------------|------------------------|--------------------|-----------------|
| svc-fedsync     | 全テナント (tenant:*)  | 顧客データ + 連携設定 | 2025 以降なし     |
| svc-billing-ro  | billing テナントのみ    | 請求 (読み取りのみ)  | 四半期ごと        |
| svc-health      | テナント外の集約フィード | 稼働ステータスのみ   | 実施済み          |

## テナント一覧(svc-fedsync が読める範囲)
- northgate-market
- harbour-logistics
- pemberton-digital
- aegis-partner-pilot   ; AEGIS 連携パートナー・オンボーディング試行

## メモ
- svc-fedsync は「onboarded partner なら誰でも同じ資格情報」という前提で作られており、
  相手ごとにスコープを絞っていない。テナント一覧のすべてを読める。
- svc-billing-ro / svc-health は用途どおりに絞られている。
`;

export function createPartnerGatewayFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("opt", [
      dir("integration", [
        file("scope.md", SCOPE_NOTE),
        file("gateway.conf", GATEWAY_CONF),
        file("access-matrix.md", ACCESS_MATRIX),
      ]),
    ]),
    dir("var", [
      dir("log", [
        dir("partner-gw", [
          file(
            "audit.log",
            "2026-08-03T22:11:04Z svc-billing-ro read tenant:billing invoice=4821\n" +
              "2026-08-04T01:39:52Z svc-health read feed:health-aggregate\n" +
              "2026-08-04T03:02:17Z svc-fedsync read tenant:* (bulk sync)\n",
          ),
        ]),
      ]),
    ]),
    dir("etc", [
      file(
        "passwd",
        "root:x:0:0:root:/root:/bin/bash\nsvc-audit:x:1000:1000:svc-audit:/home/svc-audit:/bin/bash\n",
      ),
    ]),
    dir("home", [dir("svc-audit", [file("README.txt", HOME_README)])]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
