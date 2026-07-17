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
