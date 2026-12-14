export type FormatAction =
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "heading"
  | "bullet"
  | "checklist"
  | "quote"
  | "divider";

export interface TextEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function wrapInline(
  value: string,
  start: number,
  end: number,
  marker: string,
  placeholder: string,
): TextEditResult {
  const selected = value.slice(start, end);
  const len = marker.length;

  // Toggle off if selection is already wrapped inside markers
  if (
    start >= len &&
    value.slice(start - len, start) === marker &&
    value.slice(end, end + len) === marker
  ) {
    const next = value.slice(0, start - len) + selected + value.slice(end + len);
    return { value: next, selectionStart: start - len, selectionEnd: end - len };
  }

  if (selected.length > 0) {
    const next = value.slice(0, start) + marker + selected + marker + value.slice(end);
    return {
      value: next,
      selectionStart: start + len,
      selectionEnd: end + len,
    };
  }

  const next = value.slice(0, start) + marker + placeholder + marker + value.slice(end);
  return {
    value: next,
    selectionStart: start + len,
    selectionEnd: start + len + placeholder.length,
  };
}

function toggleLinePrefix(
  value: string,
  start: number,
  end: number,
  prefix: string,
  matchRe: RegExp,
): TextEditResult {
  const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const rawLineEnd = value.indexOf("\n", end);
  const lineEnd = rawLineEnd === -1 ? value.length : rawLineEnd;

  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const allMatched = lines.every((line) => matchRe.test(line));

  const nextLines = lines.map((line) => {
    if (allMatched) {
      return line.replace(matchRe, "");
    }
    if (matchRe.test(line)) return line;
    return `${prefix}${line}`;
  });

  const replacement = nextLines.join("\n");
  const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);

  if (lines.length === 1) {
    const delta = replacement.length - block.length;
    const nextPos = Math.max(lineStart, end + delta);
    return {
      value: nextValue,
      selectionStart: Math.max(lineStart, start + delta),
      selectionEnd: nextPos,
    };
  }

  return {
    value: nextValue,
    selectionStart: lineStart,
    selectionEnd: lineStart + replacement.length,
  };
}

export function applyFormatAction(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: FormatAction,
): TextEditResult {
  switch (action) {
    case "bold":
      return wrapInline(value, selectionStart, selectionEnd, "**", "bold text");
    case "italic":
      return wrapInline(value, selectionStart, selectionEnd, "*", "italic text");
    case "strike":
      return wrapInline(value, selectionStart, selectionEnd, "~~", "strikethrough");
    case "code": {
      const selected = value.slice(selectionStart, selectionEnd);
      if (selected.includes("\n")) {
        const block = `\`\`\`\n${selected}\n\`\`\``;
        const next = value.slice(0, selectionStart) + block + value.slice(selectionEnd);
        return {
          value: next,
          selectionStart: selectionStart + 4,
          selectionEnd: selectionStart + 4 + selected.length,
        };
      }
      return wrapInline(value, selectionStart, selectionEnd, "`", "code");
    }
    case "heading":
      return toggleLinePrefix(value, selectionStart, selectionEnd, "## ", /^#{1,4}\s+/);
    case "bullet":
      return toggleLinePrefix(value, selectionStart, selectionEnd, "- ", /^[-*+]\s+(?!\[[ xX]\])/);
    case "checklist":
      return toggleLinePrefix(value, selectionStart, selectionEnd, "- [ ] ", /^[-*+]\s+\[[ xX]\]\s+/);
    case "quote":
      return toggleLinePrefix(value, selectionStart, selectionEnd, "> ", /^>\s?/);
    case "divider": {
      const before = value.slice(0, selectionStart);
      const after = value.slice(selectionEnd);
      const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
      const insert = `${needsLeadingNewline ? "\n\n" : before.endsWith("\n\n") || before.length === 0 ? "" : "\n"}---\n\n`;
      const next = before + insert + after;
      const cursor = before.length + insert.length;
      return { value: next, selectionStart: cursor, selectionEnd: cursor };
    }
  }
}

export function handleSmartEnter(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): TextEditResult | null {
  if (selectionStart !== selectionEnd) return null;

  const lineStart = value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
  const currentLineBeforeCursor = value.slice(lineStart, selectionStart);
  const lineEndIdx = value.indexOf("\n", selectionStart);
  const fullLine = value.slice(lineStart, lineEndIdx === -1 ? value.length : lineEndIdx);

  // Checklist line
  const taskMatch = currentLineBeforeCursor.match(/^([ \t]*[-*+]\s+\[)[ xX](\]\s+)(.*)$/);
  if (taskMatch) {
    if (!taskMatch[3].trim() && fullLine.trim().length <= 5) {
      // Clear empty task prefix
      const next = value.slice(0, lineStart) + value.slice(selectionStart);
      return { value: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = `\n${taskMatch[1]} ${taskMatch[2]}`;
    const next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
    const cursor = selectionStart + insert.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  }

  // Bullet line
  const bulletMatch = currentLineBeforeCursor.match(/^([ \t]*[-*+]\s+)(.*)$/);
  if (bulletMatch) {
    if (!bulletMatch[2].trim() && fullLine.trim().length <= 1) {
      const next = value.slice(0, lineStart) + value.slice(selectionStart);
      return { value: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = `\n${bulletMatch[1]}`;
    const next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
    const cursor = selectionStart + insert.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  }

  // Numbered list line
  const orderedMatch = currentLineBeforeCursor.match(/^([ \t]*)(\d+)(\.\s+)(.*)$/);
  if (orderedMatch) {
    if (!orderedMatch[4].trim() && fullLine.trim() === `${orderedMatch[2]}.`) {
      const next = value.slice(0, lineStart) + value.slice(selectionStart);
      return { value: next, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const nextNum = Number(orderedMatch[2]) + 1;
    const insert = `\n${orderedMatch[1]}${nextNum}${orderedMatch[3]}`;
    const next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
    const cursor = selectionStart + insert.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  }

  return null;
}

export function handleSmartTab(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  outdent: boolean,
): TextEditResult {
  const lineStart = value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
  const rawLineEnd = value.indexOf("\n", selectionEnd);
  const lineEnd = rawLineEnd === -1 ? value.length : rawLineEnd;

  if (selectionStart === selectionEnd && !outdent) {
    const next = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
    return {
      value: next,
      selectionStart: selectionStart + 2,
      selectionEnd: selectionEnd + 2,
    };
  }

  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  let firstDelta = 0;

  const updated = lines.map((line, idx) => {
    if (outdent) {
      if (line.startsWith("  ")) {
        if (idx === 0) firstDelta = -2;
        return line.slice(2);
      }
      if (line.startsWith("\t") || line.startsWith(" ")) {
        if (idx === 0) firstDelta = -1;
        return line.slice(1);
      }
      return line;
    }
    if (idx === 0) firstDelta = 2;
    return `  ${line}`;
  });

  const replacement = updated.join("\n");
  const next = value.slice(0, lineStart) + replacement + value.slice(lineEnd);

  if (selectionStart === selectionEnd) {
    const pos = Math.max(lineStart, selectionStart + firstDelta);
    return { value: next, selectionStart: pos, selectionEnd: pos };
  }

  return {
    value: next,
    selectionStart: Math.max(lineStart, selectionStart + firstDelta),
    selectionEnd: lineStart + replacement.length,
  };
}

export function toggleCheckboxAtLine(content: string, lineIndex: number): string {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  if (lineIndex < 0 || lineIndex >= lines.length) return content;
  const line = lines[lineIndex];
  const match = line.match(/^([ \t]*[-*+]\s+\[)([ xX])(\].*)$/);
  if (!match) return content;
  const nextMark = match[2].toLowerCase() === "x" ? " " : "x";
  lines[lineIndex] = `${match[1]}${nextMark}${match[3]}`;
  return lines.join("\n");
}
