import { describe, expect, it } from "vitest";
import { dir, file, VirtualFileSystem } from "../fs/vfs";
import { CommandContext, RequestLineOptions } from "../shell/context";
import { SessionState } from "../shell/session";
import { BankManager } from "../missions/bankManager";
import { ChatManager } from "../missions/chatManager";
import { MissionManager } from "../missions/missionManager";
import { dirNames, fileNames, ls, cd, cat, grep } from "./basic";
import { runLine } from "../shell/interpreter";

function makeCtx() {
  const lines: string[] = [];
  // /home/user に 通常 + 隠しのエントリを混在させる。
  const fs = new VirtualFileSystem(
    dir("/", [
      dir("home", [
        dir("user", [
          file("readme.txt", "hello"),
          file(".secret", "hidden file"),
          dir("config", [file("site.conf", "k=v")]),
          dir(".vault", [file("note.txt", "hidden dir content")]),
        ]),
      ]),
    ]),
  );
  const session = new SessionState(fs);
  const ctx: CommandContext = {
    session,
    missions: new MissionManager(),
    chat: new ChatManager(),
    bank: new BankManager(),
    print: (l = "") => lines.push(l),
    printContent: (l = "") => lines.push(l),
    printError: (l = "") => lines.push(l),
    clear: () => (lines.length = 0),
    requestLine: async (_p: string, _o?: RequestLineOptions) => "",
  };
  return { ctx, lines, session };
}

describe("パーツ選択の候補: 隠しエントリは ls -a するまで出さない", () => {
  it("dirNames/fileNames は既定で隠しを除外し、includeHidden で含める", () => {
    const { ctx } = makeCtx();
    expect(dirNames(ctx)).toEqual(["config"]);
    expect(fileNames(ctx)).toEqual(["readme.txt"]);
    expect(dirNames(ctx, true)).toEqual(expect.arrayContaining(["config", ".vault"]));
    expect(fileNames(ctx, true)).toEqual(expect.arrayContaining(["readme.txt", ".secret"]));
  });

  it("cd / cat のスロット候補は、その場所で ls -a するまで隠しを出さない", async () => {
    const { ctx } = makeCtx();
    const cdSlot = cd.parts![0];
    const catSlot = cat.parts![0];
    expect(cdSlot.getChoices(ctx)).not.toContain(".vault");
    expect(catSlot.getChoices(ctx)).not.toContain(".secret");

    await runLine("ls -a", ctx);

    expect(cdSlot.getChoices(ctx)).toContain(".vault");
    expect(catSlot.getChoices(ctx)).toContain(".secret");
  });

  it("ls スロットに自由入力欄は無く、-a オプションのチップがある", () => {
    expect(ls.parts!.some((s) => s.allowFreeText)).toBe(false);
    expect(ls.parts![0].getChoices(makeCtx().ctx)).toContain("-a");
  });

  it("ls -a はそのディレクトリ限定で有効(別ディレクトリでは再度 -a が要る)", async () => {
    const { ctx } = makeCtx();
    await runLine("ls -a", ctx); // /home/user を reveal
    await runLine("cd config", ctx);
    const cdSlot = cd.parts![0];
    // config には隠しは無いが、reveal 状態も引き継がない(キーが別ディレクトリ)。
    expect(ctx.session.isHiddenRevealed("/home/user")).toBe(true);
    expect(ctx.session.isHiddenRevealed("/home/user/config")).toBe(false);
    void cdSlot;
  });

  it("cd / grep 対象スロットに自由入力欄は無い。grep の検索パターンだけ自由入力が残る", () => {
    expect(cd.parts!.some((s) => s.allowFreeText)).toBe(false);
    const [, patternSlot, targetSlot] = grep.parts!;
    expect(patternSlot.allowFreeText).toBe(true);
    expect(targetSlot.allowFreeText).toBeFalsy();
  });
});
