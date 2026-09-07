export type VNode = VFile | VDir;

export interface VFile {
  type: "file";
  name: string;
  content: string;
  mode?: string;
}

export interface VDir {
  type: "dir";
  name: string;
  children: Map<string, VNode>;
}

/** VDirの直列化形。children(Map)はJSON.stringifyでは空オブジェクトになってしまうため配列に変換する。 */
export interface SerializedVDir {
  type: "dir";
  name: string;
  children: SerializedVNode[];
}
export type SerializedVNode = VFile | SerializedVDir;

export function dir(name: string, children: VNode[] = []): VDir {
  const map = new Map<string, VNode>();
  for (const child of children) map.set(child.name, child);
  return { type: "dir", name, children: map };
}

export function file(name: string, content: string, mode?: string): VFile {
  return { type: "file", name, content, mode };
}

function serializeNode(node: VNode): SerializedVNode {
  if (node.type === "file") return node;
  return { type: "dir", name: node.name, children: [...node.children.values()].map(serializeNode) };
}

function deserializeNode(node: SerializedVNode): VNode {
  if (node.type === "file") return node;
  return dir(node.name, node.children.map(deserializeNode));
}

function normalizeSegments(path: string, cwd: string[]): string[] {
  const base = path.startsWith("/") ? [] : [...cwd];
  const parts = path.split("/").filter((p) => p.length > 0);
  for (const part of parts) {
    if (part === ".") continue;
    if (part === "..") {
      base.pop();
    } else {
      base.push(part);
    }
  }
  return base;
}

export class VirtualFileSystem {
  private root: VDir;
  cwd: string[];

  constructor(root: VDir) {
    this.root = root;
    this.cwd = this.homeDir();
  }

  // 既定のcwdは/home直下の最初のディレクトリ(そのホストのログインユーザーのホーム)にする。
  // 以前は["home", "user"]に固定していたため、sshUserが"user"以外のホスト(ops/staff/archive等)
  // では実在しないパスがcwdになり、相対パスでのcat/ls等が全て失敗する潜在バグだった。
  private homeDir(): string[] {
    const home = this.root.children.get("home");
    const firstHomeDir = home?.type === "dir" ? [...home.children.values()].find((c) => c.type === "dir") : undefined;
    return firstHomeDir ? ["home", firstHomeDir.name] : ["home", "user"];
  }

  /** カレントディレクトリをホームへ戻す(2026-07-31新設、ミッション開始時のリセット用)。 */
  resetCwd(): void {
    this.cwd = this.homeDir();
  }

  private resolveNode(segments: string[]): VNode | null {
    let node: VNode = this.root;
    for (const seg of segments) {
      if (node.type !== "dir") return null;
      const next = node.children.get(seg);
      if (!next) return null;
      node = next;
    }
    return node;
  }

  resolvePath(path: string): string[] {
    return normalizeSegments(path, this.cwd);
  }

  pathToString(segments: string[]): string {
    return "/" + segments.join("/");
  }

  get pwd(): string {
    return this.pathToString(this.cwd);
  }

  stat(path: string): VNode | null {
    return this.resolveNode(this.resolvePath(path));
  }

  list(path: string = "."): { ok: true; entries: VNode[] } | { ok: false; error: string } {
    const node = this.resolveNode(this.resolvePath(path));
    if (!node) return { ok: false, error: `ls: cannot access '${path}': No such file or directory` };
    if (node.type !== "dir") return { ok: false, error: `ls: cannot access '${path}': Not a directory` };
    return { ok: true, entries: [...node.children.values()] };
  }

  changeDir(path: string): { ok: true } | { ok: false; error: string } {
    const segments = this.resolvePath(path);
    const node = this.resolveNode(segments);
    if (!node) return { ok: false, error: `cd: no such file or directory: ${path}` };
    if (node.type !== "dir") return { ok: false, error: `cd: not a directory: ${path}` };
    this.cwd = segments;
    return { ok: true };
  }

  /**
   * 指定ディレクトリ配下を再帰的に辿り、ファイルを絶対パス付きで列挙する(2026-07-28新設、
   * `grep -r`向け)。`resolveNode`は内部専用のため、`stat`のような単一ノード取得では
   * 「配下すべてのファイル」を集められず、この探索専用メソッドが必要になる。
   */
  walkFiles(path: string = "."): { path: string; file: VFile }[] {
    const startSegments = this.resolvePath(path);
    const startNode = this.resolveNode(startSegments);
    if (!startNode || startNode.type !== "dir") return [];
    const results: { path: string; file: VFile }[] = [];
    const walk = (node: VDir, segments: string[]): void => {
      for (const child of node.children.values()) {
        const childSegments = [...segments, child.name];
        if (child.type === "file") {
          results.push({ path: this.pathToString(childSegments), file: child });
        } else {
          walk(child, childSegments);
        }
      }
    };
    walk(startNode, startSegments);
    return results;
  }

  readFile(path: string): { ok: true; content: string } | { ok: false; error: string } {
    const node = this.resolveNode(this.resolvePath(path));
    if (!node) return { ok: false, error: `cat: ${path}: No such file or directory` };
    if (node.type !== "file") return { ok: false, error: `cat: ${path}: Is a directory` };
    return { ok: true, content: node.content };
  }

  writeFile(path: string, content: string): { ok: true } | { ok: false; error: string } {
    const segments = this.resolvePath(path);
    const name = segments[segments.length - 1];
    const parentSegments = segments.slice(0, -1);
    const parent = this.resolveNode(parentSegments);
    if (!parent || parent.type !== "dir") {
      return { ok: false, error: `No such file or directory: ${path}` };
    }
    parent.children.set(name, file(name, content));
    return { ok: true };
  }

  /** プレイヤーの改変(ファイルの作成・削除等)を含めまるごと保存する。cwdも含む(design memo「セーブ・ニューゲーム」参照)。 */
  toJSON(): { root: SerializedVDir; cwd: string[] } {
    return { root: serializeNode(this.root) as SerializedVDir, cwd: [...this.cwd] };
  }

  static fromJSON(data: { root: SerializedVDir; cwd: string[] }): VirtualFileSystem {
    const vfs = new VirtualFileSystem(deserializeNode(data.root) as VDir);
    vfs.cwd = [...data.cwd];
    return vfs;
  }

  /** 既存インスタンスの内容をセーブデータで丸ごと置き換える(`docs/15` item 11。
   *  `session.baseVfs` は各所へ参照が渡っていて差し替えられないため、中身だけ入れ替える)。 */
  replaceState(data: { root: SerializedVDir; cwd: string[] }): void {
    this.root = deserializeNode(data.root) as VDir;
    this.cwd = [...data.cwd];
  }
}
