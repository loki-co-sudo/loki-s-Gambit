import { describe, expect, it } from "vitest";
import { createInitialFileSystem } from "./world";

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
});
