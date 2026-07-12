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

export function dir(name: string, children: VNode[] = []): VDir {
  const map = new Map<string, VNode>();
  for (const child of children) map.set(child.name, child);
  return { type: "dir", name, children: map };
}

export function file(name: string, content: string, mode?: string): VFile {
  return { type: "file", name, content, mode };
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
  cwd: string[] = ["home", "user"];

  constructor(root: VDir) {
    this.root = root;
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
}
