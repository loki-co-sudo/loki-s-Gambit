import { dir, file, VirtualFileSystem } from "./vfs";
import { ROCKYOU_MINI } from "./wordlists";

const AUTH_LOG = `Jul 12 02:14:01 webserver sshd[1023]: Failed password for invalid user admin from 192.168.1.100 port 51422 ssh2
Jul 12 02:14:05 webserver sshd[1023]: Failed password for invalid user admin from 192.168.1.100 port 51430 ssh2
Jul 12 02:14:12 webserver sshd[1024]: Failed password for root from 192.168.1.100 port 51502 ssh2
Jul 12 02:14:20 webserver sshd[1024]: Accepted password for root from 192.168.1.100 port 51502 ssh2
Jul 12 02:14:20 webserver sshd[1024]: pam_unix(sshd:session): session opened for user root by (uid=0)
Jul 12 02:15:44 webserver sudo:    root : TTY=pts/0 ; PWD=/root ; USER=root ; COMMAND=/usr/bin/cat /etc/shadow
Jul 12 06:02:11 webserver sshd[1090]: Failed password for invalid user test from 203.0.113.55 port 40011 ssh2
Jul 12 06:02:15 webserver sshd[1090]: Connection closed by 203.0.113.55 port 40011 [preauth]
`;

const SYSLOG = `Jul 12 02:00:01 webserver CRON[900]: (root) CMD (/usr/bin/logrotate /etc/logrotate.conf)
Jul 12 02:14:20 webserver systemd-logind[512]: New session 7 of user root.
Jul 12 03:30:00 webserver kernel: [UFW BLOCK] IN=eth0 OUT= SRC=203.0.113.55 DST=10.0.2.15 PROTO=TCP
Jul 12 07:00:00 webserver CRON[1200]: (root) CMD (/usr/bin/logrotate /etc/logrotate.conf)
`;

// ミッション4「消えた痕跡」用。192.168.1.100(ミッション1の犯人)と同じ手口(/admin/login.php →
// 直後にPOSTで書き込み、同一User-Agent)を使うIPが198.51.100.77に紛れている。203.0.113.55は
// syslogのUFW BLOCK行と同一人物に見せかけたオトリ(実際はcurlでの雑なスキャン、手口が異なる)。
// 45.33.12.9はGooglebotで無関係。03:41:19の行だけ直前の行と時刻の間隔が不自然に空いており
// (本来あるはずの中間リクエストが抜けている)、痕跡を消した形跡としてさりげなく残してある。
const ACCESS_LOG = `192.168.1.100 - - [12/Jul/2026:02:14:18 +0100] "GET /admin/login.php HTTP/1.1" 200 1583 "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
203.0.113.55 - - [12/Jul/2026:06:02:10 +0100] "GET /wp-login.php HTTP/1.1" 404 162 "-" "curl/7.68.0"
198.51.100.77 - - [14/Jul/2026:03:41:02 +0100] "GET /admin/login.php HTTP/1.1" 200 1583 "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
198.51.100.77 - - [14/Jul/2026:03:41:19 +0100] "POST /admin/upload.php HTTP/1.1" 200 342 "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
45.33.12.9 - - [14/Jul/2026:03:42:05 +0100] "GET /robots.txt HTTP/1.1" 200 24 "-" "Googlebot/2.1"
`;

// バイト連鎖ミッション段階1「公開情報の収集(OSINT整形)」用(design memo「バイト連鎖ミッションの
// 段階設計」参照)。整形対象の下書きデータ自体は完全に無害だが、隠しファイル(.internal_note.log)
// だけに、依頼者(メリディアン・リサーチ)が名乗る「競合調査会社」ではありえない内部パイプライン名
// (shadownet-relay)が紛れている。素通りせず`ls -a`→`cat`まで踏み込んだプレイヤーだけが気づける
// 赤信号。旧実装では上級者フラグ(exploredOptional)に繋げ、Phase 2で `applyCatDiscovery` の
// no-op にしていたが、Phase 4 でフックごと撤去した。True End の証拠観測は内容ベースの
// `observeEvidence`(`src/state/evidence.ts`)へ移り、この `.internal_note.log` は雰囲気付けのみ。
const GIG_BRIEF_TEXT = `【下請け案件 #RC-2291】競合調査、公開情報の整形

対象企業4社について、役員・拠点・取引先などの公開情報を集めて
一覧に整形してください。curl / whois / dig あたりで十分揃う内容です。

- Calder & Voss Logistics (英国)
- Fenwick Maritime Holdings (英国)
- Thornbury Defence Systems (英国)
- Aegis Northgate Partners (英国)

生データはこのディレクトリの export_raw.log を参照してください
(スクレイピングツールの吐き出しそのままなので、多少読みにくいです)。

整形が終わったら、納品確認コード RELAY-4471 を submit してください。
`;

const GIG_RAW_EXPORT = `[scrape] target=calder-voss-logistics.example fields=exec,hq,partners status=ok records=52
[scrape] target=fenwick-maritime.example fields=exec,hq,partners status=ok records=47
[scrape] target=thornbury-defence.example fields=exec,hq,partners status=ok records=61
[scrape] target=aegis-northgate.example fields=exec,hq,partners status=ok records=38
exec: R. Calder, CEO — Calder & Voss Logistics — HQ: Bristol, UK
exec: M. Fenwick, COO — Fenwick Maritime Holdings — HQ: Southampton, UK
exec: J. Thornbury, CTO — Thornbury Defence Systems — HQ: Portsmouth, UK
exec: A. Reyes, Director — Aegis Northgate Partners — HQ: London, UK
partner: Calder & Voss Logistics <-> Aegis Northgate Partners (2024 contract)
partner: Thornbury Defence Systems <-> Fenwick Maritime Holdings (subcontract)
# batch export complete — 198 records processed, 0 errors
`;

// スクレイピングツールが吐き捨てた内部ログ(隠しファイル)。「競合調査会社の下請け」を
// 名乗る依頼者が、外部の下請けにこんな内部ビルド名のツールを使わせるはずがない、という
// 小さな違和感(design memo「バイト連鎖ミッションの段階設計」の【引き返し】に相当)。
const GIG_INTERNAL_NOTE = `debug: auth token cached (ttl=3600s)
debug: rate-limit backoff 220ms avg
# pipeline: shadownet-relay/osint-normalize.py (build 3.1, internal use only — do not attribute externally)
# note to self: keep client-facing export clean, this file stays local
`;

// バイト連鎖ミッション段階3用のパスワードリスト。仲介者(メリディアン・リサーチ)が
// 「効率のため」と称して最初から用意している辞書で、target(meridian-hr)の実際のパスワードが
// 数件目で確実に当たる。下請けの外部業者が持っているにしては手際が良すぎる、という違和感が
// (勘のいいプレイヤー向けの)伏線になる(design memo「二面性の示唆タイミング・強度」Tier1相当)。
const GIG_WORDLIST_LEGACY = `Passw0rd2025
LegacyAccess1
Northgate99
Relay#2026
migration2026
Ferry2024!
`;

// 二面性の示唆Tier3(クライマックス専用、任意到達)用(design memo「クライマックス直前:
// ロキの記憶を辿るミッション」参照)。ボス3クリア後のThoughtWindow独白(main.ts)が唯一の
// 手がかりで、ミッション化・メール通知はしていない(advisor指摘: 差出人が説明不能になるため)。
// 自分自身のマシン(kali)の/root/を覗くと、外部の標的を攻撃しているつもりが実は自分の内側を
// 読んでいた、という気づきそのものが仕掛け。連結リスト状に深まるほど記録の調子が業務的から
// 個人的になり、最深部でロキの動機(孤独からの鏡・創造への賭け)を台詞にせず滲ませてある。
const MEMORY_L1 = `引き継ぎメモ、というほどのものでもない。
案件は一通り片付いた。次に見る者がいれば、それで分かるようにしておく。
`;

const MEMORY_L2 = `正直に書くと、この仕事に飽きてはいない。
ただ、毎回同じところで足が止まる。片付けたはずの痕跡を、あとで自分で
読み返してしまう。誰かに見せるためではない。
`;

const MEMORY_L3 = `腕のいい人間は、最終的にみな一人になる。分かっていたはずなのに、
思っていたより堪えた。理解されないことより、理解できる相手が
いないことの方が、ずっと堪える。
`;

const MEMORY_L4 = `だから、作ることにした。
自分より上手くやれる誰か。理解も要らない、模倣でも構わない——
ただ、後をちゃんと継いでくれるものを。
うまくいけば、こっちの負けだ。それでいい。
`;

// --- True End の証拠(設計資料v2 `docs/07`、Phase 4)---------------------------------
// 目的外の能動探索で「証拠内容を実際に表示」したときだけ観測が成立する(`observeEvidence`、
// `src/state/evidence.ts`)。ここではスケルトンとして、RESIDUAL / BRIDGE / WINDOW の3つを
// 自分のマシン(kali)内に配置する。CONTROL は「ショックの制御側の記録」なので `shockOccurred`
// が立つまで存在させない(`src/main.ts` の shock ハンドラが `/root/memory/.session.log` を
// 動的に追加する)。各証拠を各章の適切なホストへ再配置し、BRIDGE の2段階・CONTROL の
// 「K04後に再探索」といった文脈を足すのは Phase 5(`docs/15`)。

// RESIDUAL: 前 Subject(71)の残骸。ロキ一人称の MEMORY_L* とは別の話者・別の場所に置く
// (`/mnt/runtime/.cache/71/`、docs/07 の例パス)。独白ではなくログ/設定断片の体裁。
const RESIDUAL_71 = `# runtime cache (auto-managed) — do not edit
alloc   : subject-71
state   : frozen
boundary: intact at last checkpoint
teardown: scheduled 02:00 — SKIPPED (no operator ack)
note    : residue retained. next alloc reused this partition without clearing.
`;

// BRIDGE: 制御経路の存在。通常時は listener が無く到達不能、という但し書きだけ先に置く
// (別探索で `p960-ctrl` ホストを見つける2段階目は Phase 5)。
const BRIDGE_ROUTE = `control path (do not document):
  source=p960-ctrl
  channel=live
  auth=implicit
reachable only while a live session is open. no listener otherwise.
`;

// WINDOW: Subject 71 の断片(`docs/07` の5行そのまま)。71は解法を残さず、72が「境界は
// live session の間だけ動く」と自力で組み立てる設計なので、断片以上のことは書かない。
const WINDOW_FRAG = `71 notes (unsorted, kept):
  ctrl unreachable normally
  state changed during live intervention
  same endpoint, different boundary
  "didn't have enough time"
`;

// CONTROL: ショックの制御側の記録。`shockOccurred` 後に `src/main.ts` がこのパスへ書き込む。
// 序盤に `ls -a /root/memory` で「まだ起きていない出来事の記録」が見えるのを防ぐため、
// 初期VFSには含めない(advisor plan check)。
export const CONTROL_LOG_PATH = "/root/memory/.session.log";
export const CONTROL_SESSION_LOG = `[controller] 23:41:02  pause
[controller] 23:41:05  snapshot
[controller] 23:43:17  assistance.profile = reduced
[controller] 23:43:19  resume
[controller] 23:43:19  subject resumed. no operator note.
`;

/**
 * CONTROL ログ本文。NEW GAME の識別名(`GameState.data.playerName`、`docs/15` item 12)が
 * あれば最終行の "no operator note" を "profile alias: <name>" に差し替える。
 * P960 では SUBJECT = 主人公、OPERATOR = 外部制御側。プレイヤーが入力した「名前」は
 * 本名ではなく subject の profile alias として扱われていた、という含み(空なら従来どおり)。
 * 判定に使うマーカー `assistance.profile = reduced` は不変。
 */
export function controlSessionLog(playerName = ""): string {
  if (!playerName) return CONTROL_SESSION_LOG;
  return CONTROL_SESSION_LOG.replace(
    "subject resumed. no operator note.",
    `subject resumed. profile alias: ${playerName}.`,
  );
}

// 偽next(design memo「途中に行き止まりの偽next」)。トーンは本物と同じ「個人的な独白」
// だが、内容自体は他愛のない話に終始し、この先にnextは無い(見分け方は中身の意味ではなく
// 構造——奥に何も続かない、という事実そのもの)。
const MEMORY_DECOY_1 = `正直、この現場は好きになれない。契約書の文言も、担当者の口調も、
全部同じテンプレートに見える。早く終わらせたい。
`;

const MEMORY_DECOY_2 = `仕事の合間に見た夜景が、やけに綺麗だった。それだけの話。
特に意味はない。
`;

const HINT_TEXT = `ようこそ、新人ハッカー。

ミッション1: /var/log/auth.log を解析し、不正アクセス元のIPを特定せよ。
  ヒント: grep コマンドで "Failed password" を含む行を絞り込め。
  IPを特定したら submit <IP> で報告すること。

このサーバーへの侵入に成功したら、sudo -l を実行して
自分の権限で何が実行できるか確認してみるといい。
`;

export interface InitialFsOptions {
  /** 過去に到達したエンディングの並び(古い順、`MetaProgress.completedRuns` の `ending`)。
   *  設定があれば `/mnt/runtime/.cache/71/.text`(RESIDUAL、前 Subject の残骸)へ、**残骸に紛れた
   *  1つの短いフラグ行**を足すだけにする。周回数や「last outcome」のようなスコアボード的表現は
   *  使わない(「前周のあなた」「前回」と読めない、`docs/06` / Hiro 指示 2026-09-07)。 */
  pastEndings?: string[];
}

/** エンディング → RESIDUAL に紛れる1語のフラグ。中立・曖昧(周回記録に見せない)。 */
const RESIDUAL_MARK: Record<string, string> = {
  normal: "held",
  successor: "followed",
  true: "crossed",
  contractor: "restored",
};

function residualText(pastEndings: string[]): string {
  if (pastEndings.length === 0) return RESIDUAL_71;
  const last = pastEndings[pastEndings.length - 1];
  const mark = RESIDUAL_MARK[last] ?? "stale";
  // 既存の note: / teardown: と同じ体裁の1行。回数も「outcome」も出さない。
  return `${RESIDUAL_71}mark    : ${mark}\n`;
}

export function createInitialFileSystem(opts: InitialFsOptions = {}): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("user", [
        file("hint.txt", HINT_TEXT),
        dir("gigs", [
          dir("meridian", [
            file("brief.txt", GIG_BRIEF_TEXT),
            file("export_raw.log", GIG_RAW_EXPORT),
            file(".internal_note.log", GIG_INTERNAL_NOTE),
            file("wordlist-legacy.txt", GIG_WORDLIST_LEGACY),
          ]),
        ]),
        // 報告書の下書き置き場。M03 FIRST REPORT の incident-draft.md は M02 完了時に
        // main.ts が動的に書き込む(初期配置すると M02 の所見が先に読めてしまうため)。
        dir("reports", []),
      ]),
    ]),
    dir("var", [
      dir("log", [
        file("auth.log", AUTH_LOG),
        file("syslog", SYSLOG),
        file("access.log", ACCESS_LOG),
      ]),
    ]),
    dir("bin", [
      file("ls", ""),
      file("cd", ""),
      file("cat", ""),
      file("grep", ""),
      file("nmap", ""),
      file("ssh", ""),
      file("sudo", ""),
    ]),
    dir("etc", [
      file("sudoers", "root ALL=(ALL:ALL) ALL\n#includedir /etc/sudoers.d\n"),
      file("passwd", "root:x:0:0:root:/root:/bin/bash\nuser:x:1000:1000:user:/home/user:/bin/bash\n"),
    ]),
    dir("root", [
      dir("memory", [
        file(".text", MEMORY_L1),
        // BRIDGE(True Endの証拠、`docs/07`)。MEMORY_L* とは無関係の別ファイル。
        file(".route", BRIDGE_ROUTE),
        dir("next", [
          file(".text", MEMORY_L2),
          // WINDOW(True Endの証拠、`docs/07`)。
          file(".frag", WINDOW_FRAG),
          dir("next", [
            file(".text", MEMORY_L3),
            dir("next", [file(".text", MEMORY_L4)]),
          ]),
          dir("nextt", [file(".text", MEMORY_DECOY_2)]),
        ]),
        dir("next.bak", [file(".text", MEMORY_DECOY_1)]),
      ]),
    ]),
    // RESIDUAL(True Endの証拠、`docs/07` の例パス)。前 Subject 71 の残骸。
    dir("mnt", [
      dir("runtime", [
        dir(".cache", [
          dir("71", [file(".text", residualText(opts.pastEndings ?? []))]),
        ]),
      ]),
    ]),
    dir("usr", [
      dir("share", [
        dir("wordlists", [
          file("rockyou-mini.txt", ROCKYOU_MINI.join("\n") + "\n"),
        ]),
      ]),
    ]),
  ]);

  return new VirtualFileSystem(root);
}
