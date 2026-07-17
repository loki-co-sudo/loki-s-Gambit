import { dir, file, VirtualFileSystem } from "./vfs";

/** ストーリーの初期ファイルシステム(world.ts)にある辞書と同内容。訓練用に独立して持たせておく。 */
const ROCKYOU_MINI = ["123456", "password", "letmein", "qwerty123", "Summer2024!", "dragon2024"].join("\n") + "\n";

const README_TEXT = `トレーニングレンジへようこそ。
ここはストーリーとは切り離された練習専用の環境です。壊れても実害はありません。

各ドリルの説明はTRAININGアプリの一覧に表示されています。
見つけた答えは report <値> で報告してください。
`;

/** TRAININGモードの各ドリルで使う、ストーリーとは独立したローカルVFS(kali相当)。 */
export function createTrainingRangeFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [dir("user", [file("readme.txt", README_TEXT)])]),
    dir("usr", [dir("share", [dir("wordlists", [file("rockyou-mini.txt", ROCKYOU_MINI)])])]),
  ]);

  return new VirtualFileSystem(root);
}
