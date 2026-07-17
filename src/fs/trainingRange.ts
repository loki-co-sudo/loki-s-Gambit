import { dir, file, VirtualFileSystem } from "./vfs";
import { ROCKYOU_MINI } from "./wordlists";

/** ストーリーの初期ファイルシステム(world.ts)と共通の辞書。hydra No.1用。 */
const WORDLIST_SMALL = ROCKYOU_MINI.join("\n") + "\n";

/**
 * gobuster(ディレクトリ探索)用の簡易wordlist。実機のdirb/dirbuster系common.txtに相当するもので、
 * rockyou系(パスワード辞書)とは別物。gobuster実装自体はHostDef.webPathsを参照しVFSは読まないため
 * 機能上は使われないが、syntax表示のリアルさのために用意する。
 */
const DIR_COMMON = [
  "admin",
  "api",
  "assets",
  "backup",
  "images",
  "login",
  "old-site",
  "uploads",
].join("\n") + "\n";

/** hydra No.2用。No.1より多い14件、正解("trustno1")は中盤より後ろに置いてある。 */
const WORDLIST_MEDIUM =
  [
    "123456",
    "password",
    "qwerty",
    "admin123",
    "welcome1",
    "letmein",
    "monkey123",
    "sunshine22",
    "dragon2024",
    "master2023",
    "trustno1",
    "hunter22",
    "changeme1",
    "backup2022",
  ].join("\n") + "\n";

/** hydra No.3用。No.2よりさらに多い19件、正解("winter2025")は終盤付近(ただし最後ではない)に置いてある。 */
const WORDLIST_LARGE =
  [
    "123456",
    "password",
    "123456789",
    "qwerty",
    "letmein",
    "admin123",
    "welcome1",
    "monkey123",
    "football7",
    "iloveyou1",
    "sunshine22",
    "princess99",
    "dragon2024",
    "shadow55",
    "master2023",
    "superman1",
    "trustno1",
    "winter2025",
    "spring2024",
  ].join("\n") + "\n";

const README_TEXT = `トレーニングレンジへようこそ。
ここはストーリーとは切り離された練習専用の環境です。壊れても実害はありません。

各ドリルの説明はTRAININGアプリの一覧に表示されています。
見つけた答えは report <値> で報告してください。
`;

/** TRAININGモードの各ドリルで使う、ストーリーとは独立したローカルVFS(kali相当)。 */
export function createTrainingRangeFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [dir("user", [file("readme.txt", README_TEXT)])]),
    dir("usr", [
      dir("share", [
        dir("wordlists", [
          file("rockyou-mini.txt", WORDLIST_SMALL),
          file("wordlist-medium.txt", WORDLIST_MEDIUM),
          file("wordlist-large.txt", WORDLIST_LARGE),
          file("common.txt", DIR_COMMON),
        ]),
      ]),
    ]),
  ]);

  return new VirtualFileSystem(root);
}
