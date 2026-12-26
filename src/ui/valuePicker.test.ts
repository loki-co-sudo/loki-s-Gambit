import { describe, expect, it } from "vitest";
import { findValueAt, matchChoice } from "./valuePicker";

describe("matchChoice", () => {
  it("完全一致する選択肢を返す", () => {
    expect(matchChoice(["..", "config"], "config")).toBe("config");
  });
  it("IPは user@ や URL に埋め込まれた選択肢にも一致する", () => {
    expect(matchChoice(["user@10.0.2.50"], "10.0.2.50")).toBe("user@10.0.2.50");
    expect(matchChoice(["http://10.0.2.50/"], "10.0.2.50")).toBe("http://10.0.2.50/");
  });
  it("別のIPの一部には一致しない", () => {
    expect(matchChoice(["user@10.0.2.50"], "10.0.2.5")).toBeNull();
    expect(matchChoice(["user@110.0.2.5"], "10.0.2.5")).toBeNull();
  });
  it("IP以外は部分一致させない", () => {
    expect(matchChoice(["config-old"], "config")).toBeNull();
  });
});

describe("findValueAt", () => {
  const values = ["10.0.2.5", "10.0.2.50", "site.conf", "conf", "4021"];
  it("タップ位置にある値を返す", () => {
    expect(findValueAt("config  site.conf  notes", 10, values)).toBe("site.conf");
    expect(findValueAt("  4021 ?  00:00 sshd", 4, values)).toBe("4021");
  });
  it("重なる値は長い方を選ぶ", () => {
    expect(findValueAt("ssh user@10.0.2.50", 12, values)).toBe("10.0.2.50");
  });
  it("値の無い位置では null", () => {
    expect(findValueAt("config  site.conf  notes", 21, values)).toBeNull();
  });
  it("別の語の一部には反応しない", () => {
    expect(findValueAt("pid 14021", 6, values)).toBeNull();
    expect(findValueAt("site.conf.bak", 3, values)).toBeNull();
  });
  it("文末の句点が付いていても拾う", () => {
    expect(findValueAt("対象は 10.0.2.50.", 8, values)).toBe("10.0.2.50");
  });
});
