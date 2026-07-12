import { describe, expect, it } from "vitest";
import { tokenize } from "./tokenizer";

describe("tokenize", () => {
  it("splits on whitespace", () => {
    expect(tokenize("ls -la /var/log")).toEqual(["ls", "-la", "/var/log"]);
  });

  it("respects double quotes", () => {
    expect(tokenize('grep "Failed password" auth.log')).toEqual([
      "grep",
      "Failed password",
      "auth.log",
    ]);
  });

  it("respects single quotes", () => {
    expect(tokenize("echo 'hello world'")).toEqual(["echo", "hello world"]);
  });

  it("collapses repeated whitespace", () => {
    expect(tokenize("  ls   -a  ")).toEqual(["ls", "-a"]);
  });

  it("returns an empty array for blank input", () => {
    expect(tokenize("   ")).toEqual([]);
  });
});
