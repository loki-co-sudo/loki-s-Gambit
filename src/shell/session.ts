import { VirtualFileSystem } from "../fs/vfs";

export interface HostSession {
  hostname: string;
  user: string;
  isRoot: boolean;
  vfs: VirtualFileSystem;
}

export class SessionState {
  private stack: HostSession[];
  /**
   * `ls -a` で隠しエントリ(ドット始まり)を表示したディレクトリの集合（`hostname:絶対パス` でキー）。
   * パーツ選択UIのファイル/ディレクトリ候補は、実シェルの `ls` 既定に合わせて通常は隠しを出さず、
   * そのディレクトリで一度 `ls -a` すると以降は候補にも出す（`docs/07` の自発的な隠し探索を尊重）。
   * `resetToBase()`（ミッション切り替え）でクリアする。セーブには持ち越さない。
   */
  private hiddenRevealed = new Set<string>();

  constructor(localVfs: VirtualFileSystem, opts?: { hostname?: string }) {
    this.stack = [{ hostname: opts?.hostname ?? "kali", user: "user", isRoot: false, vfs: localVfs }];
  }

  /** `ls -a` が実行されたディレクトリ（絶対パス）を「隠しも表示済み」として記録する。 */
  revealHidden(absPath: string): void {
    this.hiddenRevealed.add(`${this.current.hostname}:${absPath}`);
  }

  /** そのディレクトリ（絶対パス）で既に `ls -a` 済みか。 */
  isHiddenRevealed(absPath: string): boolean {
    return this.hiddenRevealed.has(`${this.current.hostname}:${absPath}`);
  }

  get current(): HostSession {
    return this.stack[this.stack.length - 1];
  }

  get vfs(): VirtualFileSystem {
    return this.current.vfs;
  }

  /** ローカル(kali、スタックの底)のVFS。リモート接続中でも自分のマシンを指す。 */
  get baseVfs(): VirtualFileSystem {
    return this.stack[0].vfs;
  }

  get isRemote(): boolean {
    return this.stack.length > 1;
  }

  pushHost(entry: HostSession): void {
    this.stack.push(entry);
  }

  popHost(): boolean {
    if (this.stack.length <= 1) return false;
    this.stack.pop();
    return true;
  }

  /** 新しいミッション開始時に呼ぶ(2026-07-31新設)。前のミッションでssh接続したまま・
   *  深い階層に`cd`したままの状態を引き継がないよう、リモート接続を全て閉じ(base=ローカルの
   *  kaliホストまでpopし)、ローカルのカレントディレクトリもホームへ戻す。 */
  resetToBase(): void {
    while (this.popHost()) {
      // baseだけになるまでpopし続ける(popHostは1件のみの時false)。
    }
    this.stack[0].vfs.resetCwd();
    this.hiddenRevealed.clear();
  }

  becomeRoot(): void {
    this.current.isRoot = true;
    this.current.user = "root";
  }

  get prompt(): string {
    const { hostname, user, isRoot, vfs } = this.current;
    const symbol = isRoot ? "#" : "$";
    const home = user === "root" ? "/root" : `/home/${user}`;
    const displayPath = vfs.pwd === home ? "~" : vfs.pwd;
    return `${user}@${hostname}:${displayPath}${symbol} `;
  }
}
