import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `ここが何のサーバーかは分からない。
gobusterで表を洗ってみた方が早そうだ。
`;

/** バイト連鎖ミッション段階2「企業ネットワークの外形マッピング」用の標的
 *  (design memo「バイト連鎖ミッションの段階設計」参照)。まだSSHでの内部侵入までは要求しない
 *  (段階4以降で使う想定)ため、中身は最小限。 */
export function createOutpostRelayFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [dir("staff", [file("welcome.txt", WELCOME_TEXT)])]),
    dir("etc", [file("passwd", "root:x:0:0:root:/root:/bin/bash\nstaff:x:1000:1000:staff:/home/staff:/bin/bash\n")]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
