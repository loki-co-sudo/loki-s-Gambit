import { describe, expect, it } from "vitest";
import { createInitialFileSystem } from "./world";
import { VirtualFileSystem } from "./vfs";

describe("VirtualFileSystem", () => {
  it("starts in /home/user", () => {
    const vfs = createInitialFileSystem();
    expect(vfs.pwd).toBe("/home/user");
  });

  it("lists the home directory contents", () => {
    const vfs = createInitialFileSystem();
    const result = vfs.list(".");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entries.map((n) => n.name)).toContain("hint.txt");
    }
  });

  it("changes directory with relative and absolute paths", () => {
    const vfs = createInitialFileSystem();
    expect(vfs.changeDir("/var/log").ok).toBe(true);
    expect(vfs.pwd).toBe("/var/log");
    expect(vfs.changeDir("..").ok).toBe(true);
    expect(vfs.pwd).toBe("/var");
  });

  it("returns an error for a missing directory", () => {
    const vfs = createInitialFileSystem();
    const result = vfs.changeDir("/no/such/place");
    expect(result.ok).toBe(false);
  });

  it("reads file contents with cat", () => {
    const vfs = createInitialFileSystem();
    const result = vfs.readFile("/home/user/hint.txt");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content).toContain("ミッション1");
    }
  });

  it("finds the suspicious IP inside auth.log", () => {
    const vfs = createInitialFileSystem();
    const result = vfs.readFile("/var/log/auth.log");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content).toContain("192.168.1.100");
    }
  });

  it("walkFiles recursively lists files under a directory with absolute paths", () => {
    const vfs = createInitialFileSystem();
    const results = vfs.walkFiles("/var/log");
    const paths = results.map((r) => r.path);
    expect(paths).toContain("/var/log/auth.log");
    // ディレクトリ自体は含まれない、ファイルのみ列挙される。
    expect(results.every((r) => r.file.type === "file")).toBe(true);
  });

  it("walkFiles returns an empty array for a missing or non-directory path", () => {
    const vfs = createInitialFileSystem();
    expect(vfs.walkFiles("/no/such/place")).toEqual([]);
    expect(vfs.walkFiles("/home/user/hint.txt")).toEqual([]);
  });

  it("round-trips through toJSON/fromJSON, including player edits and cwd", () => {
    const vfs = createInitialFileSystem();
    vfs.changeDir("/var/log");
    vfs.writeFile("notes.txt", "痕跡を消した");
    const restored = VirtualFileSystem.fromJSON(vfs.toJSON());

    expect(restored.pwd).toBe("/var/log");
    const note = restored.readFile("notes.txt");
    expect(note.ok).toBe(true);
    if (note.ok) expect(note.content).toBe("痕跡を消した");
    // 元からあった静的コンテンツも一緒に復元されていること。
    const authLog = restored.readFile("auth.log");
    expect(authLog.ok).toBe(true);
  });
});
