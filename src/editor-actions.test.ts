import { describe, expect, it } from "bun:test";
import {
  applyFormatAction,
  handleSmartEnter,
  handleSmartTab,
  toggleCheckboxAtLine,
} from "./editor-actions";

describe("editor-actions", () => {
  it("wraps and unwraps inline bold formatting", () => {
    const wrapped = applyFormatAction("hello world", 6, 11, "bold");
    expect(wrapped.value).toBe("hello **world**");
    expect(wrapped.selectionStart).toBe(8);
    expect(wrapped.selectionEnd).toBe(13);

    const unwrapped = applyFormatAction(wrapped.value, wrapped.selectionStart, wrapped.selectionEnd, "bold");
    expect(unwrapped.value).toBe("hello world");
    expect(unwrapped.selectionStart).toBe(6);
    expect(unwrapped.selectionEnd).toBe(11);
  });

  it("toggles checklist prefix on lines", () => {
    const added = applyFormatAction("Buy tea", 0, 7, "checklist");
    expect(added.value).toBe("- [ ] Buy tea");

    const removed = applyFormatAction(added.value, 0, added.value.length, "checklist");
    expect(removed.value).toBe("Buy tea");
  });

  it("auto-continues checklists, bullets, and numbered lists on Enter", () => {
    const taskNext = handleSmartEnter("- [x] Pack coat", 15, 15);
    expect(taskNext?.value).toBe("- [x] Pack coat\n- [ ] ");

    const clearEmptyTask = handleSmartEnter("- [ ] ", 6, 6);
    expect(clearEmptyTask?.value).toBe("");

    const orderedNext = handleSmartEnter("2. Second beat", 14, 14);
    expect(orderedNext?.value).toBe("2. Second beat\n3. ");
  });

  it("indents and outdents lines with Tab and Shift+Tab", () => {
    const indented = handleSmartTab("- one\n- two", 0, 11, false);
    expect(indented.value).toBe("  - one\n  - two");

    const outdented = handleSmartTab(indented.value, 0, indented.value.length, true);
    expect(outdented.value).toBe("- one\n- two");
  });

  it("toggles a checkbox on a specific line index", () => {
    const doc = "# Tasks\n- [ ] First\n- [x] Second";
    expect(toggleCheckboxAtLine(doc, 1)).toBe("# Tasks\n- [x] First\n- [x] Second");
    expect(toggleCheckboxAtLine(doc, 2)).toBe("# Tasks\n- [ ] First\n- [ ] Second");
  });
});
