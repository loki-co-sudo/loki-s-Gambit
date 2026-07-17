/**
 * `<textarea rows="1">`を1行入力(Enterで送信)のUIとして使いつつ、内容が画面端に達したら
 * 本物の端末のように下段へ折り返して縦に伸びるようにする(`<input type="text">`は折り返さず
 * 内部で横スクロールしてしまい、先に打った文字がプロンプトの下に隠れて見えなくなってしまうため)。
 * `.value`への直接代入はresizeイベントを発火しないため、値を変更する箇所は必ず
 * `setInputValue`経由にすること(Terminal/DefenseConsole/TrainingConsoleの各inputEl操作箇所)。
 */
export function setupAutoGrow(el: HTMLTextAreaElement): void {
  el.addEventListener("input", () => resizeToFit(el));
  resizeToFit(el);
}

export function resizeToFit(el: HTMLTextAreaElement): void {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export function setInputValue(el: HTMLTextAreaElement, value: string): void {
  el.value = value;
  resizeToFit(el);
}
