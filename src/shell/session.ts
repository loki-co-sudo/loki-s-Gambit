import { VirtualFileSystem } from "../fs/vfs";

export interface HostSession {
  hostname: string;
  user: string;
  isRoot: boolean;
  vfs: VirtualFileSystem;
}

export class SessionState {
  private stack: HostSession[];

  constructor(localVfs: VirtualFileSystem, opts?: { hostname?: string }) {
    this.stack = [{ hostname: opts?.hostname ?? "kali", user: "user", isRoot: false, vfs: localVfs }];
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
