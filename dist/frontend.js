// src/editor-actions.ts
function wrapInline(value, start, end, marker, placeholder) {
  const selected = value.slice(start, end);
  const len = marker.length;
  if (start >= len && value.slice(start - len, start) === marker && value.slice(end, end + len) === marker) {
    const next2 = value.slice(0, start - len) + selected + value.slice(end + len);
    return { value: next2, selectionStart: start - len, selectionEnd: end - len };
  }
  if (selected.length > 0) {
    const next2 = value.slice(0, start) + marker + selected + marker + value.slice(end);
    return {
      value: next2,
      selectionStart: start + len,
      selectionEnd: end + len
    };
  }
  const next = value.slice(0, start) + marker + placeholder + marker + value.slice(end);
  return {
    value: next,
    selectionStart: start + len,
    selectionEnd: start + len + placeholder.length
  };
}
function toggleLinePrefix(value, start, end, prefix, matchRe) {
  const lineStart = value.lastIndexOf(`
`, Math.max(0, start - 1)) + 1;
  const rawLineEnd = value.indexOf(`
`, end);
  const lineEnd = rawLineEnd === -1 ? value.length : rawLineEnd;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split(`
`);
  const allMatched = lines.every((line) => matchRe.test(line));
  const nextLines = lines.map((line) => {
    if (allMatched) {
      return line.replace(matchRe, "");
    }
    if (matchRe.test(line))
      return line;
    return `${prefix}${line}`;
  });
  const replacement = nextLines.join(`
`);
  const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);
  if (lines.length === 1) {
    const delta = replacement.length - block.length;
    const nextPos = Math.max(lineStart, end + delta);
    return {
      value: nextValue,
      selectionStart: Math.max(lineStart, start + delta),
      selectionEnd: nextPos
    };
  }
  return {
    value: nextValue,
    selectionStart: lineStart,
    selectionEnd: lineStart + replacement.length
  };
}
function applyFormatAction(value, selectionStart, selectionEnd, action) {
  switch (action) {
    case "bold":
      return wrapInline(value, selectionStart, selectionEnd, "**", "bold text");
    case "italic":
      return wrapInline(value, selectionStart, selectionEnd, "*", "italic text");
    case "strike":
      return wrapInline(value, selectionStart, selectionEnd, "~~", "strikethrough");
    case "code": {
      const selected = value.slice(selectionStart, selectionEnd);
      if (selected.includes(`
`)) {
        const block = `\`\`\`
${selected}
\`\`\``;
        const next = value.slice(0, selectionStart) + block + value.slice(selectionEnd);
        return {
          value: next,
          selectionStart: selectionStart + 4,
          selectionEnd: selectionStart + 4 + selected.length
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
      const needsLeadingNewline = before.length > 0 && !before.endsWith(`
`);
      const insert = `${needsLeadingNewline ? `

` : before.endsWith(`

`) || before.length === 0 ? "" : `
`}---

`;
      const next = before + insert + after;
      const cursor = before.length + insert.length;
      return { value: next, selectionStart: cursor, selectionEnd: cursor };
    }
  }
}
function handleSmartEnter(value, selectionStart, selectionEnd) {
  if (selectionStart !== selectionEnd)
    return null;
  const lineStart = value.lastIndexOf(`
`, Math.max(0, selectionStart - 1)) + 1;
  const currentLineBeforeCursor = value.slice(lineStart, selectionStart);
  const lineEndIdx = value.indexOf(`
`, selectionStart);
  const fullLine = value.slice(lineStart, lineEndIdx === -1 ? value.length : lineEndIdx);
  const taskMatch = currentLineBeforeCursor.match(/^([ \t]*[-*+]\s+\[)[ xX](\]\s+)(.*)$/);
  if (taskMatch) {
    if (!taskMatch[3].trim() && fullLine.trim().length <= 5) {
      const next2 = value.slice(0, lineStart) + value.slice(selectionStart);
      return { value: next2, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = `
${taskMatch[1]} ${taskMatch[2]}`;
    const next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
    const cursor = selectionStart + insert.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  }
  const bulletMatch = currentLineBeforeCursor.match(/^([ \t]*[-*+]\s+)(.*)$/);
  if (bulletMatch) {
    if (!bulletMatch[2].trim() && fullLine.trim().length <= 1) {
      const next2 = value.slice(0, lineStart) + value.slice(selectionStart);
      return { value: next2, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = `
${bulletMatch[1]}`;
    const next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
    const cursor = selectionStart + insert.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  }
  const orderedMatch = currentLineBeforeCursor.match(/^([ \t]*)(\d+)(\.\s+)(.*)$/);
  if (orderedMatch) {
    if (!orderedMatch[4].trim() && fullLine.trim() === `${orderedMatch[2]}.`) {
      const next2 = value.slice(0, lineStart) + value.slice(selectionStart);
      return { value: next2, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const nextNum = Number(orderedMatch[2]) + 1;
    const insert = `
${orderedMatch[1]}${nextNum}${orderedMatch[3]}`;
    const next = value.slice(0, selectionStart) + insert + value.slice(selectionEnd);
    const cursor = selectionStart + insert.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  }
  return null;
}
function handleSmartTab(value, selectionStart, selectionEnd, outdent) {
  const lineStart = value.lastIndexOf(`
`, Math.max(0, selectionStart - 1)) + 1;
  const rawLineEnd = value.indexOf(`
`, selectionEnd);
  const lineEnd = rawLineEnd === -1 ? value.length : rawLineEnd;
  if (selectionStart === selectionEnd && !outdent) {
    const next2 = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
    return {
      value: next2,
      selectionStart: selectionStart + 2,
      selectionEnd: selectionEnd + 2
    };
  }
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split(`
`);
  let firstDelta = 0;
  const updated = lines.map((line, idx) => {
    if (outdent) {
      if (line.startsWith("  ")) {
        if (idx === 0)
          firstDelta = -2;
        return line.slice(2);
      }
      if (line.startsWith("\t") || line.startsWith(" ")) {
        if (idx === 0)
          firstDelta = -1;
        return line.slice(1);
      }
      return line;
    }
    if (idx === 0)
      firstDelta = 2;
    return `  ${line}`;
  });
  const replacement = updated.join(`
`);
  const next = value.slice(0, lineStart) + replacement + value.slice(lineEnd);
  if (selectionStart === selectionEnd) {
    const pos = Math.max(lineStart, selectionStart + firstDelta);
    return { value: next, selectionStart: pos, selectionEnd: pos };
  }
  return {
    value: next,
    selectionStart: Math.max(lineStart, selectionStart + firstDelta),
    selectionEnd: lineStart + replacement.length
  };
}
function toggleCheckboxAtLine(content, lineIndex) {
  const lines = content.replace(/\r\n/g, `
`).split(`
`);
  if (lineIndex < 0 || lineIndex >= lines.length)
    return content;
  const line = lines[lineIndex];
  const match = line.match(/^([ \t]*[-*+]\s+\[)([ xX])(\].*)$/);
  if (!match)
    return content;
  const nextMark = match[2].toLowerCase() === "x" ? " " : "x";
  lines[lineIndex] = `${match[1]}${nextMark}${match[3]}`;
  return lines.join(`
`);
}

// src/markdown.ts
function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
function appendInlineMarkdown(parent, text, doc) {
  const tokenRe = /(`[^`\n]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*\*([^*\n]+)\*\*\*)|(\*\*([^*\n]+)\*\*|__([^_\n]+)__)|(~~([^~\n]+)~~)|(\*([^*\n]+)\*|_([^_\n]+)_)/g;
  let cursor = 0;
  let match;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > cursor) {
      parent.appendChild(doc.createTextNode(text.slice(cursor, match.index)));
    }
    if (match[1]) {
      const code = doc.createElement("code");
      code.textContent = match[1].slice(1, -1);
      parent.appendChild(code);
    } else if (match[2]) {
      const label = match[3] ?? "";
      const href = match[4] ?? "";
      if (isSafeHttpUrl(href)) {
        const link = doc.createElement("a");
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        appendInlineMarkdown(link, label, doc);
        parent.appendChild(link);
      } else {
        parent.appendChild(doc.createTextNode(match[2]));
      }
    } else if (match[5]) {
      const strong = doc.createElement("strong");
      const em = doc.createElement("em");
      appendInlineMarkdown(em, match[6] ?? "", doc);
      strong.appendChild(em);
      parent.appendChild(strong);
    } else if (match[7]) {
      const strong = doc.createElement("strong");
      appendInlineMarkdown(strong, match[8] ?? match[9] ?? "", doc);
      parent.appendChild(strong);
    } else if (match[10]) {
      const del = doc.createElement("del");
      appendInlineMarkdown(del, match[11] ?? "", doc);
      parent.appendChild(del);
    } else if (match[12]) {
      const em = doc.createElement("em");
      appendInlineMarkdown(em, match[13] ?? match[14] ?? "", doc);
      parent.appendChild(em);
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    parent.appendChild(doc.createTextNode(text.slice(cursor)));
  }
}
function renderMarkdownToFragment(source, doc = document, options = {}) {
  const fragment = doc.createDocumentFragment();
  const normalized = source.replace(/\r\n/g, `
`);
  if (!normalized.trim()) {
    const empty = doc.createElement("p");
    empty.className = "ln-md-empty";
    empty.textContent = "Nothing written yet. Switch to Write to start jotting down ideas.";
    fragment.appendChild(empty);
    return fragment;
  }
  const lines = normalized.split(`
`);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const fenceMatch = line.match(/^[ \t]*```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1]?.trim() ?? "";
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^[ \t]*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length)
        i += 1;
      const codeText = codeLines.join(`
`);
      const wrap = doc.createElement("div");
      wrap.className = "ln-md-codewrap";
      const head = doc.createElement("div");
      head.className = "ln-md-codehead";
      const langEl = doc.createElement("span");
      langEl.className = "ln-md-codelang";
      langEl.textContent = lang || "code";
      head.appendChild(langEl);
      const copyBtn = doc.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "ln-md-codecopy";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", () => {
        if (options.onCopyCode) {
          options.onCopyCode(codeText, copyBtn);
        } else if (typeof navigator !== "undefined" && navigator.clipboard) {
          navigator.clipboard.writeText(codeText).then(() => {
            copyBtn.textContent = "Copied";
            setTimeout(() => {
              copyBtn.textContent = "Copy";
            }, 1400);
          });
        }
      });
      head.appendChild(copyBtn);
      const pre = doc.createElement("pre");
      const code = doc.createElement("code");
      code.textContent = codeText;
      pre.appendChild(code);
      wrap.append(head, pre);
      fragment.appendChild(wrap);
      continue;
    }
    if (/^[ \t]*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      fragment.appendChild(doc.createElement("hr"));
      i += 1;
      continue;
    }
    const headingMatch = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const heading = doc.createElement(`h${level}`);
      appendInlineMarkdown(heading, headingMatch[2], doc);
      fragment.appendChild(heading);
      i += 1;
      continue;
    }
    if (/^[ \t]*>/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^[ \t]*>/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^[ \t]*>\s?/, ""));
        i += 1;
      }
      const bq = doc.createElement("blockquote");
      bq.appendChild(renderMarkdownToFragment(quoteLines.join(`
`), doc, options));
      fragment.appendChild(bq);
      continue;
    }
    if (/^[ \t]*[-*+]\s+/.test(line)) {
      const ul = doc.createElement("ul");
      let hasTask = false;
      while (i < lines.length && /^[ \t]*[-*+]\s+/.test(lines[i])) {
        const lineIndex = i;
        const rawItem = lines[i];
        const taskMatch = rawItem.match(/^[ \t]*[-*+]\s+\[([ xX])\]\s*(.*)$/);
        const li = doc.createElement("li");
        if (taskMatch) {
          hasTask = true;
          const checked = taskMatch[1].toLowerCase() === "x";
          li.className = checked ? "ln-md-task is-done" : "ln-md-task";
          const label = doc.createElement("label");
          label.className = "ln-md-task-label";
          const checkbox = doc.createElement("input");
          checkbox.type = "checkbox";
          checkbox.className = "ln-md-checkbox";
          checkbox.checked = checked;
          checkbox.dataset.lineIndex = String(lineIndex);
          checkbox.addEventListener("change", () => {
            options.onToggleCheckbox?.(lineIndex);
          });
          const box = doc.createElement("span");
          box.className = "ln-md-checkbox-box";
          box.setAttribute("aria-hidden", "true");
          const textSpan = doc.createElement("span");
          textSpan.className = "ln-md-task-text";
          appendInlineMarkdown(textSpan, taskMatch[2] || " ", doc);
          label.append(checkbox, box, textSpan);
          li.appendChild(label);
        } else {
          const itemText = rawItem.replace(/^[ \t]*[-*+]\s+/, "");
          appendInlineMarkdown(li, itemText, doc);
        }
        ul.appendChild(li);
        i += 1;
      }
      if (hasTask)
        ul.classList.add("ln-md-task-list");
      fragment.appendChild(ul);
      continue;
    }
    if (/^[ \t]*\d+\.\s+/.test(line)) {
      const ol = doc.createElement("ol");
      while (i < lines.length && /^[ \t]*\d+\.\s+/.test(lines[i])) {
        const li = doc.createElement("li");
        const itemText = lines[i].replace(/^[ \t]*\d+\.\s+/, "");
        appendInlineMarkdown(li, itemText, doc);
        ol.appendChild(li);
        i += 1;
      }
      fragment.appendChild(ol);
      continue;
    }
    const paraLines = [];
    while (i < lines.length && lines[i].trim() && !/^[ \t]*```/.test(lines[i]) && !/^#{1,4}\s+/.test(lines[i]) && !/^[ \t]*>/.test(lines[i]) && !/^[ \t]*[-*+]\s+/.test(lines[i]) && !/^[ \t]*\d+\.\s+/.test(lines[i]) && !/^[ \t]*([-*_])(?:\s*\1){2,}\s*$/.test(lines[i])) {
      paraLines.push(lines[i]);
      i += 1;
    }
    const p = doc.createElement("p");
    paraLines.forEach((pLine, idx) => {
      if (idx > 0)
        p.appendChild(doc.createElement("br"));
      appendInlineMarkdown(p, pLine, doc);
    });
    fragment.appendChild(p);
  }
  return fragment;
}

// src/types.ts
var NOTE_ACCENTS = [
  "default",
  "violet",
  "amber",
  "emerald",
  "rose",
  "sky"
];
var NOTE_FONTS = ["sans", "serif", "mono"];
var SORT_MODES = ["updated", "created", "title"];

// src/model.ts
var MAX_NOTES = 500;
var MAX_NOTE_TITLE_LENGTH = 160;
var MAX_NOTE_CONTENT_LENGTH = 250000;
var MAX_TAGS_PER_NOTE = 12;
var MAX_TAG_LENGTH = 32;
var DEFAULT_PREFERENCES = {
  font: "sans",
  sortBy: "updated",
  showFormattingBar: true,
  lastActiveNoteId: null
};
var NOTE_TEMPLATES = [
  {
    id: "blank",
    label: "Blank note",
    subtitle: "Clean sheet, ready to write",
    title: "",
    content: "",
    accent: "default",
    tags: []
  },
  {
    id: "scratchpad",
    label: "Session notes",
    subtitle: "Plot threads, cues, and details",
    title: "Session Notes",
    content: [
      "## Key Details",
      "- ",
      "",
      "## Open Threads",
      "- [ ] ",
      "",
      "## Snippets & Quotes",
      "> "
    ].join(`
`),
    accent: "violet",
    tags: ["session"]
  },
  {
    id: "checklist",
    label: "Quick checklist",
    subtitle: "Interactive tasks you can check off",
    title: "Checklist",
    content: [
      "- [ ] First item",
      "- [ ] Second item",
      "- [ ] Third item"
    ].join(`
`),
    accent: "emerald",
    tags: ["tasks"]
  },
  {
    id: "outline",
    label: "Scene outline",
    subtitle: "Beats, mood, and reminders",
    title: "Scene Outline",
    content: [
      "### Setting & Mood",
      "",
      "",
      "### Story Beats",
      "1. ",
      "2. ",
      "3. ",
      "",
      "### Reminders",
      "- "
    ].join(`
`),
    accent: "amber",
    tags: ["outline"]
  }
];
var fallbackIdCounter = 0;
function createNoteId(uuid) {
  if (uuid) {
    try {
      const value = uuid();
      if (typeof value === "string" && value.trim())
        return value.trim();
    } catch {}
  }
  fallbackIdCounter = (fallbackIdCounter + 1) % 1e6;
  return `note_${Date.now().toString(36)}_${fallbackIdCounter.toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
function isNoteAccent(value) {
  return typeof value === "string" && NOTE_ACCENTS.includes(value);
}
function isNoteFont(value) {
  return typeof value === "string" && NOTE_FONTS.includes(value);
}
function isSortMode(value) {
  return typeof value === "string" && SORT_MODES.includes(value);
}
function sanitizeTag(raw) {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, "-").replace(/[^\p{L}\p{N}_-]/gu, "").toLowerCase().slice(0, MAX_TAG_LENGTH);
}
function normalizeTags(raw) {
  if (!Array.isArray(raw))
    return [];
  const seen = new Set;
  const result = [];
  for (const item of raw) {
    if (typeof item !== "string")
      continue;
    const tag = sanitizeTag(item);
    if (!tag || seen.has(tag))
      continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= MAX_TAGS_PER_NOTE)
      break;
  }
  return result;
}
function normalizeTitle(raw) {
  if (typeof raw !== "string")
    return "";
  return raw.replace(/[\r\n]+/g, " ").slice(0, MAX_NOTE_TITLE_LENGTH);
}
function normalizeContent(raw) {
  if (typeof raw !== "string")
    return "";
  return raw.replace(/\r\n/g, `
`).slice(0, MAX_NOTE_CONTENT_LENGTH);
}
function normalizeNote(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object")
    return null;
  const obj = raw;
  const id = typeof obj.id === "string" && obj.id.trim().length > 0 ? obj.id.trim() : createNoteId();
  const createdAt = typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt) ? obj.createdAt : now;
  const updatedAt = typeof obj.updatedAt === "number" && Number.isFinite(obj.updatedAt) ? obj.updatedAt : createdAt;
  const trashedAt = typeof obj.trashedAt === "number" && Number.isFinite(obj.trashedAt) ? obj.trashedAt : null;
  return {
    id,
    title: normalizeTitle(obj.title),
    content: normalizeContent(obj.content),
    accent: isNoteAccent(obj.accent) ? obj.accent : "default",
    tags: normalizeTags(obj.tags),
    pinned: Boolean(obj.pinned),
    chatId: typeof obj.chatId === "string" && obj.chatId.trim() ? obj.chatId.trim() : null,
    characterId: typeof obj.characterId === "string" && obj.characterId.trim() ? obj.characterId.trim() : null,
    createdAt,
    updatedAt,
    trashedAt
  };
}
function normalizePreferences(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  return {
    font: isNoteFont(obj.font) ? obj.font : DEFAULT_PREFERENCES.font,
    sortBy: isSortMode(obj.sortBy) ? obj.sortBy : DEFAULT_PREFERENCES.sortBy,
    showFormattingBar: typeof obj.showFormattingBar === "boolean" ? obj.showFormattingBar : DEFAULT_PREFERENCES.showFormattingBar,
    lastActiveNoteId: typeof obj.lastActiveNoteId === "string" && obj.lastActiveNoteId.trim() ? obj.lastActiveNoteId.trim() : null
  };
}
function createEmptyNotebook() {
  return {
    version: 1,
    revision: 0,
    notes: [],
    preferences: { ...DEFAULT_PREFERENCES }
  };
}
function normalizeNotebook(raw) {
  if (!raw || typeof raw !== "object")
    return createEmptyNotebook();
  const obj = raw;
  const seenIds = new Set;
  const notes = [];
  if (Array.isArray(obj.notes)) {
    for (const entry of obj.notes) {
      const normalized = normalizeNote(entry);
      if (!normalized || seenIds.has(normalized.id))
        continue;
      seenIds.add(normalized.id);
      notes.push(normalized);
      if (notes.length >= MAX_NOTES)
        break;
    }
  }
  const preferences = normalizePreferences(obj.preferences);
  if (preferences.lastActiveNoteId && !notes.some((n) => n.id === preferences.lastActiveNoteId && n.trashedAt === null)) {
    preferences.lastActiveNoteId = null;
  }
  const revision = typeof obj.revision === "number" && Number.isInteger(obj.revision) && obj.revision >= 0 ? obj.revision : 0;
  return {
    version: 1,
    revision,
    notes,
    preferences
  };
}
function createNoteRecord(input, now = Date.now()) {
  return {
    id: input.id && input.id.trim() ? input.id.trim() : createNoteId(),
    title: normalizeTitle(input.title),
    content: normalizeContent(input.content),
    accent: isNoteAccent(input.accent) ? input.accent : "default",
    tags: normalizeTags(input.tags),
    pinned: Boolean(input.pinned),
    chatId: typeof input.chatId === "string" && input.chatId.trim() ? input.chatId.trim() : null,
    characterId: typeof input.characterId === "string" && input.characterId.trim() ? input.characterId.trim() : null,
    createdAt: now,
    updatedAt: now,
    trashedAt: null
  };
}
function applyNotePatch(note, patch, now = Date.now()) {
  const next = { ...note };
  let contentChanged = false;
  if (patch.title !== undefined) {
    const title = normalizeTitle(patch.title);
    if (title !== next.title) {
      next.title = title;
      contentChanged = true;
    }
  }
  if (patch.content !== undefined) {
    const content = normalizeContent(patch.content);
    if (content !== next.content) {
      next.content = content;
      contentChanged = true;
    }
  }
  if (patch.accent !== undefined && isNoteAccent(patch.accent)) {
    next.accent = patch.accent;
  }
  if (patch.tags !== undefined) {
    next.tags = normalizeTags(patch.tags);
  }
  if (patch.pinned !== undefined) {
    next.pinned = Boolean(patch.pinned);
  }
  if (patch.chatId !== undefined) {
    next.chatId = typeof patch.chatId === "string" && patch.chatId.trim() ? patch.chatId.trim() : null;
  }
  if (patch.characterId !== undefined) {
    next.characterId = typeof patch.characterId === "string" && patch.characterId.trim() ? patch.characterId.trim() : null;
  }
  if (patch.trashedAt !== undefined) {
    next.trashedAt = typeof patch.trashedAt === "number" && Number.isFinite(patch.trashedAt) ? patch.trashedAt : null;
  }
  if (contentChanged) {
    next.updatedAt = now;
  }
  return next;
}
function deriveDisplayTitle(note) {
  const explicit = note.title.trim();
  if (explicit)
    return explicit;
  const firstLine = note.content.split(`
`).map((line) => stripMarkdownInline(line).trim()).find((line) => line.length > 0);
  if (firstLine) {
    return firstLine.length > 64 ? `${firstLine.slice(0, 61).trimEnd()}…` : firstLine;
  }
  return "Untitled note";
}
function stripMarkdownInline(text) {
  return text.replace(/^#{1,6}\s+/, "").replace(/^>\s?/, "").replace(/^[-*+]\s+\[[ xX]\]\s+/, "").replace(/^[-*+]\s+/, "").replace(/^\d+\.\s+/, "").replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/(\*\*|__)(.*?)\1/g, "$2").replace(/(\*|_)(.*?)\1/g, "$2").replace(/~~(.*?)~~/g, "$1");
}
function buildNoteSnippet(note, maxLength = 135) {
  const lines = note.content.split(`
`);
  const skipFirstContentLine = !note.title.trim();
  let skippedFirst = false;
  const parts = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^```/.test(trimmed) || /^[-*_]{3,}$/.test(trimmed))
      continue;
    const cleaned = stripMarkdownInline(trimmed).trim();
    if (!cleaned)
      continue;
    if (skipFirstContentLine && !skippedFirst) {
      skippedFirst = true;
      continue;
    }
    parts.push(cleaned);
    if (parts.join(" · ").length >= maxLength + 20)
      break;
  }
  const joined = parts.join(" · ");
  if (!joined)
    return "No additional text";
  return joined.length > maxLength ? `${joined.slice(0, maxLength - 1).trimEnd()}…` : joined;
}
var CHECKBOX_LINE_RE = /^[ \t]*[-*+]\s+\[([ xX])\]\s*/;
function countChecklistItems(content) {
  let total = 0;
  let completed = 0;
  let inFence = false;
  for (const line of content.split(`
`)) {
    if (/^[ \t]*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence)
      continue;
    const match = line.match(CHECKBOX_LINE_RE);
    if (!match)
      continue;
    total += 1;
    if (match[1].toLowerCase() === "x") {
      completed += 1;
    }
  }
  return { total, completed };
}
function computeTextMetrics(content) {
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = content.length;
  const lines = content ? content.split(`
`).length : 0;
  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 220)) : 0;
  return { words, characters, lines, readingMinutes };
}
function formatRelativeTime(timestamp, now = Date.now()) {
  const diffMs = Math.max(0, now - timestamp);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 45)
    return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60)
    return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)
    return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1)
    return "Yesterday";
  if (days < 7)
    return `${days}d ago`;
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...sameYear ? {} : { year: "numeric" }
  });
}
function filterAndSortNotes(notes, options) {
  const normalizedQuery = options.query.trim().toLowerCase();
  const filtered = notes.filter((note) => {
    if (options.scope === "trash") {
      if (note.trashedAt === null)
        return false;
    } else {
      if (note.trashedAt !== null)
        return false;
      if (options.scope === "pinned" && !note.pinned)
        return false;
      if (options.scope === "chat") {
        if (!options.activeChatId || note.chatId !== options.activeChatId)
          return false;
      }
    }
    if (options.accentFilter && note.accent !== options.accentFilter) {
      return false;
    }
    if (options.tagFilter && !note.tags.includes(options.tagFilter)) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = `${note.title}
${note.content}
${note.tags.join(" ")}`.toLowerCase();
      if (!haystack.includes(normalizedQuery))
        return false;
    }
    return true;
  });
  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (options.scope !== "trash" && a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    if (options.sortBy === "title") {
      return deriveDisplayTitle(a).localeCompare(deriveDisplayTitle(b), undefined, {
        sensitivity: "base"
      });
    }
    if (options.sortBy === "created") {
      return b.createdAt - a.createdAt;
    }
    return b.updatedAt - a.updatedAt;
  });
  return sorted;
}
function collectAllTags(notes) {
  const counts = new Map;
  for (const note of notes) {
    if (note.trashedAt !== null)
      continue;
    for (const tag of note.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
function serializeNoteToMarkdown(note) {
  const lines = [];
  const title = note.title.trim();
  if (title) {
    lines.push(`# ${title}`);
    lines.push("");
  }
  if (note.tags.length > 0) {
    lines.push(note.tags.map((t) => `#${t}`).join(" "));
    lines.push("");
  }
  lines.push(note.content);
  return `${lines.join(`
`).trimEnd()}
`;
}
function slugifyFilename(title) {
  const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return slug || "untitled-note";
}
function parseImportedFile(filename, text) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json")) {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray(parsed.notes) ? parsed.notes : null;
      if (list) {
        return list.filter((item) => Boolean(item && typeof item === "object")).map((item) => ({
          title: normalizeTitle(item.title),
          content: normalizeContent(item.content),
          accent: isNoteAccent(item.accent) ? item.accent : "default",
          tags: normalizeTags(item.tags),
          pinned: Boolean(item.pinned)
        }));
      }
    } catch {}
  }
  const normalized = normalizeContent(text);
  const lines = normalized.split(`
`);
  let title = filename.replace(/\.(md|markdown|txt)$/i, "").replace(/[-_]+/g, " ").trim();
  let content = normalized;
  const headingMatch = lines[0]?.match(/^#\s+(.+)$/);
  if (headingMatch) {
    title = headingMatch[1].trim();
    content = lines.slice(1).join(`
`).replace(/^\n+/, "");
  }
  return [{ title: normalizeTitle(title), content, accent: "default", tags: [] }];
}

// src/ui/icons.ts
var NOTEPAD_DRAWER_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 3.5H7.2A2.2 2.2 0 0 0 5 5.7v12.6a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2V8l-4.5-4.5Z"/><path d="M14.5 3.5V8H19"/><path d="M8.75 12h6.5"/><path d="M8.75 15.5h4.2"/></svg>`;
var ICONS = {
  notepad: NOTEPAD_DRAWER_ICON,
  plus: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>`,
  search: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.2" cy="7.2" r="4.5"/><path d="m10.7 10.7 3 3"/></svg>`,
  close: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"/></svg>`,
  back: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>`,
  pin: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 2.5h5.6M6 2.5v3.6L4.2 8.2v1h7.6v-1L10 6.1V2.5M8 9.2v4.3"/></svg>`,
  pinFilled: `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M5.2 2.2a.7.7 0 0 0 0 1.4h.2v2.4L3.8 7.8a.7.7 0 0 0-.2.5v.9c0 .4.3.7.7.7h3v3.6a.7.7 0 0 0 1.4 0V9.9h3c.4 0 .7-.3.7-.7v-.9a.7.7 0 0 0-.2-.5L10.6 6V3.6h.2a.7.7 0 1 0 0-1.4H5.2Z"/></svg>`,
  more: `<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="3.3" cy="8" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="12.7" cy="8" r="1.25"/></svg>`,
  chat: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 4.4A2.2 2.2 0 0 1 4.8 2.2h6.4a2.2 2.2 0 0 1 2.2 2.2v4.8a2.2 2.2 0 0 1-2.2 2.2H6.6L3.4 13.7a.45.45 0 0 1-.8-.32V4.4Z"/></svg>`,
  edit: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.5a1.5 1.5 0 0 1 2.1 2.1L5.8 12.2l-3 .8.8-3 7.7-7.5Z"/></svg>`,
  eye: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 8s2.3-4 6.2-4 6.2 4 6.2 4-2.3 4-6.2 4S1.8 8 1.8 8Z"/><circle cx="8" cy="8" r="1.8"/></svg>`,
  check: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.3 3 3 6-6.3"/></svg>`,
  checklist: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m2.5 5 1.4 1.4 2.5-2.6M2.5 11l1.4 1.4 2.5-2.6M8.3 5.2h5.2M8.3 11.2h5.2"/></svg>`,
  trash: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 4.5h10.4M6 2.5h4l.5 2H5.5l.5-2ZM4.4 4.5l.6 8.8c0 .6.5 1 1 1h4c.6 0 1-.4 1-1l.6-8.8M6.8 7.3v4M9.2 7.3v4"/></svg>`,
  restore: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.6A5 5 0 1 1 4.6 11.7"/><path d="M2.5 4.2v3.6h3.6"/></svg>`,
  copy: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>`,
  download: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.8M5 7.5 8 10.6l3-3.1M3 13h10"/></svg>`,
  tag: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8.4V3.5a1 1 0 0 1 1-1h4.9l5.2 5.2a1.2 1.2 0 0 1 0 1.7l-4.2 4.2a1.2 1.2 0 0 1-1.7 0L2.5 8.4Z"/><circle cx="5.7" cy="5.7" r=".8" fill="currentColor" stroke="none"/></svg>`,
  sort: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M4.8 8h6.4M6.6 11.5h2.8"/></svg>`,
  sparkle: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2c.3 2.4 1.6 3.7 4 4-2.4.3-3.7 1.6-4 4-.3-2.4-1.6-3.7-4-4 2.4-.3 3.7-1.6 4-4Z"/><path d="M12.6 10.2c.2 1.1.8 1.7 1.9 1.9-1.1.2-1.7.8-1.9 1.9-.2-1.1-.8-1.7-1.9-1.9 1.1-.2 1.7-.8 1.9-1.9Z"/></svg>`,
  bold: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 3.2h4.2a2.4 2.4 0 0 1 0 4.8H4.5V3.2Zm0 4.8h4.8a2.4 2.4 0 0 1 0 4.8H4.5V8Z"/></svg>`,
  italic: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6.8 3.2h4.8M4.4 12.8h4.8M9.5 3.2l-3 9.6"/></svg>`,
  strike: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><path d="M2.6 8h10.8M11 5.2c-.3-1.2-1.5-2-3-2-1.6 0-2.8.8-2.8 2 0 1 .7 1.6 2 2M5.2 11c.4 1.1 1.5 1.8 3 1.8 1.7 0 2.9-.8 2.9-2.1 0-.7-.3-1.2-.8-1.6"/></svg>`,
  heading: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M4 3.2v9.6M12 3.2v9.6M4 8h8"/></svg>`,
  bullet: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><circle cx="3.3" cy="4.4" r=".9" fill="currentColor" stroke="none"/><circle cx="3.3" cy="8" r=".9" fill="currentColor" stroke="none"/><circle cx="3.3" cy="11.6" r=".9" fill="currentColor" stroke="none"/><path d="M6.4 4.4h7M6.4 8h7M6.4 11.6h7"/></svg>`,
  quote: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 5.5H4a1.5 1.5 0 0 0-1.5 1.5v2A1.5 1.5 0 0 0 4 10.5h1.5V12c0 .6-.4 1-1 1M13 5.5h-2.5A1.5 1.5 0 0 0 9 7v2a1.5 1.5 0 0 0 1.5 1.5H12V12c0 .6-.4 1-1 1"/></svg>`,
  code: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4.5 2.2 8l3.3 3.5M10.5 4.5 13.8 8l-3.3 3.5M9 3.5 7 12.5"/></svg>`,
  divider: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 8h11"/></svg>`,
  palette: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2a5.8 5.8 0 1 0 0 11.6c1 0 1.6-.6 1.6-1.3 0-.4-.2-.7-.4-1-.2-.2-.3-.5-.3-.8 0-.6.5-1.1 1.1-1.1h1.3A2.5 2.5 0 0 0 13.8 7c0-2.7-2.6-4.8-5.8-4.8Z"/><circle cx="5.2" cy="7.2" r=".7" fill="currentColor" stroke="none"/><circle cx="7.4" cy="5.2" r=".7" fill="currentColor" stroke="none"/><circle cx="10.4" cy="5.6" r=".7" fill="currentColor" stroke="none"/></svg>`
};

// src/ui/styles.ts
var NOTEPAD_CSS = `
/* ── Lumiverse Notepad — Editorial Side Drawer Surface ── */

.ln-root {
  --ln-text: var(--lumiverse-text, #f0eff5);
  --ln-muted: var(--lumiverse-text-muted, rgba(255, 255, 255, 0.65));
  --ln-dim: var(--lumiverse-text-dim, rgba(255, 255, 255, 0.42));
  --ln-bg: var(--lumiverse-surface, rgba(24, 21, 34, 0.92));
  --ln-surface: var(--lumiverse-surface-raised, rgba(35, 30, 48, 0.85));
  --ln-hover: var(--lumiverse-surface-hover, rgba(45, 40, 58, 0.9));
  --ln-fill: var(--lumiverse-fill-subtle, rgba(255, 255, 255, 0.04));
  --ln-fill-hover: var(--lumiverse-fill-hover, rgba(255, 255, 255, 0.08));
  --ln-input-bg: var(--lumiverse-input-bg, rgba(0, 0, 0, 0.16));
  --ln-border: var(--lumiverse-border, rgba(147, 112, 219, 0.14));
  --ln-border-hover: var(--lumiverse-border-hover, rgba(147, 112, 219, 0.28));
  --ln-primary: var(--lumiverse-primary, #9370db);
  --ln-primary-hover: var(--lumiverse-primary-hover, #a784ef);
  --ln-primary-soft: var(--lumiverse-primary-soft, rgba(147, 112, 219, 0.16));
  --ln-primary-text: var(--lumiverse-primary-text, #c6a5ff);
  --ln-success: var(--lumiverse-success, #22c55e);
  --ln-warning: var(--lumiverse-warning, #f59e0b);
  --ln-danger: var(--lumiverse-danger, #ef4444);
  --ln-radius-sm: var(--lumiverse-radius-sm, 6px);
  --ln-radius: var(--lumiverse-radius, 9px);
  --ln-radius-lg: var(--lumiverse-radius-lg, 13px);
  --ln-font-sans: var(--lumiverse-font-family, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif);
  --ln-font-serif: "Iowan Old Style", "Palatino Linotype", Georgia, "Times New Roman", serif;
  --ln-font-mono: var(--lumiverse-font-mono, "SF Mono", "Menlo", "Consolas", monospace);
  --ln-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* Note Accent Swatches */
  --ln-swatch-default: var(--ln-primary);
  --ln-swatch-violet: #a78bfa;
  --ln-swatch-amber: #f59e0b;
  --ln-swatch-emerald: #34d399;
  --ln-swatch-rose: #fb7185;
  --ln-swatch-sky: #38bdf8;
  --ln-note-accent: var(--ln-primary);

  container-type: inline-size;
  container-name: notepad;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  flex: 1 1 0;
  min-height: 0;
  padding-bottom: 12px;
  color: var(--ln-text);
  font-family: var(--ln-font-sans);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.ln-banner-slot {
  flex: 0 0 auto;
}

.ln-view-slot {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  height: 100%;
}

.ln-root *, .ln-root *::before, .ln-root *::after {
  box-sizing: border-box;
}

.ln-root [hidden] {
  display: none !important;
}

.ln-root :where(button, input, textarea) {
  font: inherit;
  color: inherit;
}

.ln-root[data-accent="default"] { --ln-note-accent: var(--ln-primary); }
.ln-root[data-accent="violet"]  { --ln-note-accent: var(--ln-swatch-violet); }
.ln-root[data-accent="amber"]   { --ln-note-accent: var(--ln-swatch-amber); }
.ln-root[data-accent="emerald"] { --ln-note-accent: var(--ln-swatch-emerald); }
.ln-root[data-accent="rose"]    { --ln-note-accent: var(--ln-swatch-rose); }
.ln-root[data-accent="sky"]     { --ln-note-accent: var(--ln-swatch-sky); }

/* ── Icons & Buttons ── */

.ln-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
}

.ln-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.ln-icon-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--ln-radius-sm);
  background: transparent;
  color: var(--ln-muted);
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, transform 140ms var(--ln-ease);
}

.ln-icon-btn:hover:not(:disabled) {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
  border-color: var(--ln-border);
}

.ln-icon-btn:active:not(:disabled) {
  transform: scale(0.95);
}

.ln-icon-btn.is-active {
  color: var(--ln-note-accent);
  background: color-mix(in srgb, var(--ln-note-accent) 14%, transparent);
  border-color: color-mix(in srgb, var(--ln-note-accent) 32%, var(--ln-border));
}

.ln-icon-btn.is-danger:hover:not(:disabled) {
  color: var(--ln-danger);
  background: color-mix(in srgb, var(--ln-danger) 12%, transparent);
  border-color: color-mix(in srgb, var(--ln-danger) 30%, transparent);
}

.ln-icon-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.ln-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-surface);
  color: var(--ln-text);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.005em;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms var(--ln-ease), box-shadow 160ms ease;
}

.ln-btn:hover:not(:disabled) {
  background: var(--ln-hover);
  border-color: var(--ln-border-hover);
}

.ln-btn:active:not(:disabled) {
  transform: translateY(0.5px) scale(0.985);
}

.ln-btn-primary {
  border-color: color-mix(in srgb, var(--ln-primary) 55%, var(--ln-border));
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ln-primary) 92%, white 8%),
    var(--ln-primary)
  );
  color: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.22);
}

.ln-btn-primary:hover:not(:disabled) {
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ln-primary-hover) 94%, white 6%),
    var(--ln-primary-hover)
  );
  border-color: var(--ln-primary-hover);
  box-shadow: 0 4px 12px color-mix(in srgb, var(--ln-primary) 30%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.26);
}

.ln-btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--ln-muted);
}

.ln-btn-ghost:hover:not(:disabled) {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
  border-color: var(--ln-border);
}

.ln-btn-danger {
  color: var(--ln-danger);
  border-color: color-mix(in srgb, var(--ln-danger) 30%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-danger) 8%, var(--ln-surface));
}

.ln-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ln-danger) 16%, var(--ln-surface));
  border-color: color-mix(in srgb, var(--ln-danger) 50%, var(--ln-border));
}

.ln-btn-sm {
  height: 27px;
  padding: 0 9px;
  font-size: 11.5px;
  border-radius: var(--ln-radius-sm);
}

.ln-root :where(button, input, textarea):focus-visible {
  outline: 2px solid color-mix(in srgb, var(--ln-primary) 80%, transparent);
  outline-offset: 2px;
}

/* ── Banner / Undo Toast ── */

.ln-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  margin-bottom: 10px;
  border: 1px solid var(--ln-border);
  border-left: 3px solid var(--ln-primary);
  border-radius: var(--ln-radius);
  background: var(--ln-surface);
  font-size: 12px;
  color: var(--ln-text);
  animation: ln-slide-in 180ms var(--ln-ease);
}

.ln-banner[data-tone="error"] {
  border-left-color: var(--ln-danger);
}

.ln-banner[data-tone="success"] {
  border-left-color: var(--ln-success);
}

.ln-banner-copy {
  min-width: 0;
  flex: 1;
}

.ln-banner-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

/* ── Library View ── */

.ln-library {
  display: flex;
  flex-direction: column;
  gap: 11px;
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  padding: 2px 2px 0;
  animation: ln-fade-in 170ms var(--ln-ease);
}

.ln-lib-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ln-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.ln-brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 10px;
  color: var(--ln-primary-text);
  border: 1px solid color-mix(in srgb, var(--ln-primary) 32%, var(--ln-border));
  background: linear-gradient(
    145deg,
    color-mix(in srgb, var(--ln-primary) 22%, transparent),
    color-mix(in srgb, var(--ln-primary) 6%, var(--ln-surface))
  );
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.ln-brand-mark > svg {
  width: 18px;
  height: 18px;
}

.ln-brand-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.ln-brand-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ln-brand-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.ln-count-pill {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid var(--ln-border);
  background: var(--ln-fill);
  color: var(--ln-muted);
  font-size: 10.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.ln-brand-sub {
  font-size: 11px;
  color: var(--ln-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ln-header-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

/* Search Bar */

.ln-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.ln-search-icon {
  position: absolute;
  left: 10px;
  color: var(--ln-dim);
  pointer-events: none;
  width: 14px;
  height: 14px;
}

.ln-search-input {
  width: 100%;
  height: 35px;
  padding: 0 32px 0 32px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-input-bg);
  color: var(--ln-text);
  font-size: 12.5px;
  transition: border-color 140ms ease, background 140ms ease, box-shadow 140ms ease;
}

.ln-search-input::placeholder {
  color: var(--ln-dim);
}

.ln-search-input:focus {
  outline: none;
  border-color: color-mix(in srgb, var(--ln-primary) 55%, var(--ln-border));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ln-primary) 14%, transparent);
}

.ln-search-clear {
  position: absolute;
  right: 5px;
  width: 24px;
  height: 24px;
}

.ln-search-kbd {
  position: absolute;
  right: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border: 1px solid var(--ln-border);
  border-radius: 4px;
  background: var(--ln-fill);
  color: var(--ln-dim);
  font-family: var(--ln-font-mono);
  font-size: 10px;
  pointer-events: none;
}

/* Scope & Filter Strip */

.ln-scope-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ln-scopes {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-fill);
  overflow-x: auto;
  scrollbar-width: none;
  min-width: 0;
  flex: 1;
}

.ln-scopes::-webkit-scrollbar {
  display: none;
}

.ln-scope-pill {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: calc(var(--ln-radius) - 3px);
  background: transparent;
  color: var(--ln-muted);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  flex: 1 0 auto;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}

.ln-scope-pill:hover {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
}

.ln-scope-pill.is-active {
  color: var(--ln-primary-text);
  background: var(--ln-primary-soft);
  border-color: color-mix(in srgb, var(--ln-primary) 28%, transparent);
}

.ln-scope-count {
  font-size: 10px;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}

.ln-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ln-success);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ln-success) 20%, transparent);
  flex: 0 0 auto;
}

/* Filter Meta Row (accent dots + tag chips) */

.ln-filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ln-swatch-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ln-swatch-dot {
  appearance: none;
  position: relative;
  width: 15px;
  height: 15px;
  padding: 0;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  background: var(--dot-color);
  cursor: pointer;
  transition: transform 140ms var(--ln-ease), box-shadow 140ms ease, opacity 140ms ease;
  opacity: 0.72;
}

.ln-swatch-dot:hover {
  transform: scale(1.16);
  opacity: 1;
}

.ln-swatch-dot.is-active {
  opacity: 1;
  transform: scale(1.12);
  box-shadow: 0 0 0 2px var(--ln-bg), 0 0 0 3.5px var(--dot-color);
}

.ln-tag-rail {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 1px 0;
}

.ln-tag-rail::-webkit-scrollbar {
  display: none;
}

.ln-tag-filter {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--ln-border);
  border-radius: 999px;
  background: var(--ln-fill);
  color: var(--ln-muted);
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
  transition: all 140ms ease;
}

.ln-tag-filter:hover {
  color: var(--ln-text);
  border-color: var(--ln-border-hover);
}

.ln-tag-filter.is-active {
  color: var(--ln-primary-text);
  border-color: color-mix(in srgb, var(--ln-primary) 40%, var(--ln-border));
  background: var(--ln-primary-soft);
}

/* Section Labels & Note Cards */

.ln-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 8px;
}

.ln-group-label {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  padding: 0 2px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ln-dim);
}

.ln-group-label .ln-icon {
  width: 11px;
  height: 11px;
}

.ln-card {
  --card-accent: var(--ln-border-hover);
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 11px 12px 10px 14px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius-lg);
  background: linear-gradient(
    155deg,
    color-mix(in srgb, var(--ln-surface) 94%, var(--card-accent) 6%),
    var(--ln-surface)
  );
  cursor: pointer;
  text-align: left;
  overflow: hidden;
  transition: transform 160ms var(--ln-ease), border-color 160ms ease, background 160ms ease, box-shadow 180ms ease;
}

.ln-card::before {
  content: "";
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--card-accent);
  opacity: 0.7;
  transition: opacity 160ms ease, top 160ms var(--ln-ease), bottom 160ms var(--ln-ease);
}

.ln-card[data-accent="default"] { --card-accent: var(--ln-border-hover); }
.ln-card[data-accent="default"].is-pinned { --card-accent: var(--ln-primary); }
.ln-card[data-accent="violet"]  { --card-accent: var(--ln-swatch-violet); }
.ln-card[data-accent="amber"]   { --card-accent: var(--ln-swatch-amber); }
.ln-card[data-accent="emerald"] { --card-accent: var(--ln-swatch-emerald); }
.ln-card[data-accent="rose"]    { --card-accent: var(--ln-swatch-rose); }
.ln-card[data-accent="sky"]     { --card-accent: var(--ln-swatch-sky); }

.ln-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--card-accent) 48%, var(--ln-border-hover));
  background: linear-gradient(
    155deg,
    color-mix(in srgb, var(--ln-hover) 92%, var(--card-accent) 8%),
    var(--ln-hover)
  );
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
}

.ln-card:hover::before {
  opacity: 1;
  top: 5px;
  bottom: 5px;
}

.ln-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.ln-card-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.3;
  color: var(--ln-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
}

.ln-card-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  margin: -4px -5px -4px 0;
  opacity: 0.55;
  transition: opacity 140ms ease;
}

.ln-card:hover .ln-card-actions,
.ln-card:focus-within .ln-card-actions,
.ln-card.is-pinned .ln-card-actions {
  opacity: 1;
}

.ln-card-actions .ln-icon-btn {
  width: 25px;
  height: 25px;
}

.ln-card-actions .ln-icon {
  width: 13px;
  height: 13px;
}

.ln-card-snippet {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ln-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.ln-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
  flex-wrap: wrap;
}

.ln-card-badges {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  min-width: 0;
}

.ln-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 19px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid var(--ln-border);
  background: var(--ln-fill);
  color: var(--ln-muted);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}

.ln-badge .ln-icon {
  width: 10.5px;
  height: 10.5px;
}

.ln-badge-chat {
  color: var(--ln-primary-text);
  border-color: color-mix(in srgb, var(--ln-primary) 28%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-primary) 10%, transparent);
}

.ln-badge-done {
  color: var(--ln-success);
  border-color: color-mix(in srgb, var(--ln-success) 32%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-success) 10%, transparent);
}

.ln-card-time {
  font-size: 10.5px;
  color: var(--ln-dim);
  white-space: nowrap;
  margin-left: auto;
}

/* Trash Banner */

.ln-trash-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--ln-danger) 24%, var(--ln-border));
  border-radius: var(--ln-radius);
  background: color-mix(in srgb, var(--ln-danger) 7%, var(--ln-surface));
  font-size: 11.5px;
  color: var(--ln-muted);
}

/* Empty State & Templates */

.ln-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  margin-top: 12px;
  padding: 24px 16px 20px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius-lg);
  background:
    radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--ln-primary) 13%, transparent), transparent 62%),
    var(--ln-surface);
}

.ln-empty-glyph {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--ln-primary) 30%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-primary) 13%, var(--ln-fill));
  color: var(--ln-primary-text);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--ln-primary) 14%, transparent);
}

.ln-empty-glyph > svg {
  width: 24px;
  height: 24px;
}

.ln-empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.ln-empty-copy {
  margin: 0;
  max-width: 270px;
  font-size: 12px;
  color: var(--ln-muted);
  line-height: 1.5;
}

.ln-templates {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 6px;
}

.ln-template-card {
  appearance: none;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 9px 10px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-fill);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease, transform 140ms var(--ln-ease);
}

.ln-template-card:hover {
  border-color: color-mix(in srgb, var(--ln-primary) 42%, var(--ln-border));
  background: var(--ln-fill-hover);
  transform: translateY(-1px);
}

.ln-template-card strong {
  font-size: 12px;
  font-weight: 650;
  color: var(--ln-text);
}

.ln-template-card span {
  font-size: 10.5px;
  color: var(--ln-dim);
  line-height: 1.35;
}

/* ── Focused Editor View ── */

.ln-editor {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius-lg);
  background:
    radial-gradient(ellipse 95% 28% at 50% 0%, color-mix(in srgb, var(--ln-note-accent) 11%, transparent), transparent 72%),
    var(--ln-surface);
  overflow: hidden;
  animation: ln-fade-in 170ms var(--ln-ease);
}

.ln-editor-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 9px;
  border-bottom: 1px solid var(--ln-border);
  background: color-mix(in srgb, var(--ln-surface) 80%, transparent);
}

.ln-editor-top-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.ln-back-btn {
  padding: 0 8px 0 5px;
  gap: 3px;
}

.ln-save-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--ln-dim);
  white-space: nowrap;
}

.ln-save-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ln-success);
  transition: background 180ms ease;
}

.ln-save-pill[data-state="saving"] .ln-save-dot,
.ln-save-pill[data-state="dirty"] .ln-save-dot {
  background: var(--ln-note-accent);
  animation: ln-pulse 1.2s ease-in-out infinite;
}

.ln-save-pill[data-state="error"] .ln-save-dot {
  background: var(--ln-danger);
}

.ln-editor-top-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.ln-mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--ln-border);
  border-radius: 7px;
  background: var(--ln-fill);
}

.ln-mode-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--ln-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}

.ln-mode-btn .ln-icon {
  width: 12px;
  height: 12px;
}

.ln-mode-btn:hover {
  color: var(--ln-text);
}

.ln-mode-btn.is-active {
  color: var(--ln-text);
  background: var(--ln-hover);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

/* Title & Meta Ribbon */

.ln-editor-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 13px 14px 10px;
}

.ln-title-input {
  width: 100%;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--ln-text);
  font-size: 19px;
  font-weight: 720;
  letter-spacing: -0.025em;
  line-height: 1.25;
}

.ln-title-input::placeholder {
  color: var(--ln-dim);
  font-weight: 600;
}

.ln-title-input:focus {
  outline: none;
}

.ln-meta-ribbon {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ln-tags-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}

.ln-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 21px;
  padding: 0 4px 0 7px;
  border: 1px solid color-mix(in srgb, var(--ln-note-accent) 26%, var(--ln-border));
  border-radius: 999px;
  background: color-mix(in srgb, var(--ln-note-accent) 10%, var(--ln-fill));
  color: var(--ln-text);
  font-size: 11px;
  font-weight: 550;
}

.ln-tag-chip button {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ln-dim);
  cursor: pointer;
  font-size: 12px;
  line-height: 1;
}

.ln-tag-chip button:hover {
  color: var(--ln-danger);
  background: color-mix(in srgb, var(--ln-danger) 14%, transparent);
}

.ln-tag-input {
  width: 78px;
  min-width: 64px;
  height: 21px;
  padding: 0 7px;
  border: 1px dashed var(--ln-border);
  border-radius: 999px;
  background: transparent;
  color: var(--ln-text);
  font-size: 11px;
  transition: width 160ms var(--ln-ease), border-color 140ms ease, background 140ms ease;
}

.ln-tag-input::placeholder {
  color: var(--ln-dim);
}

.ln-tag-input:focus {
  outline: none;
  width: 114px;
  border-style: solid;
  border-color: color-mix(in srgb, var(--ln-note-accent) 50%, var(--ln-border));
  background: var(--ln-input-bg);
}

/* Formatting Toolbar */

.ln-format-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 5px 10px;
  border-top: 1px solid var(--ln-border);
  border-bottom: 1px solid var(--ln-border);
  background: var(--ln-fill);
  overflow-x: auto;
  scrollbar-width: none;
}

.ln-format-bar::-webkit-scrollbar {
  display: none;
}

.ln-fmt-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 26px;
  flex: 0 0 auto;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--ln-muted);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.ln-fmt-btn .ln-icon {
  width: 14px;
  height: 14px;
}

.ln-fmt-btn:hover {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
  border-color: var(--ln-border);
}

.ln-fmt-sep {
  width: 1px;
  height: 15px;
  margin: 0 4px;
  background: var(--ln-border);
  flex: 0 0 auto;
}

/* Writing Canvas */

.ln-editor-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}

.ln-textarea {
  flex: 1 1 0;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 13px 15px 28px;
  border: 0;
  resize: none;
  overflow-y: auto;
  background: transparent;
  color: var(--ln-text);
  font-size: 13.5px;
  line-height: 1.68;
  tab-size: 2;
  caret-color: var(--ln-note-accent);
}

.ln-textarea::placeholder {
  color: var(--ln-dim);
}

.ln-textarea:focus {
  outline: none;
}

.ln-root[data-font="sans"] .ln-textarea,
.ln-root[data-font="sans"] .ln-preview {
  font-family: var(--ln-font-sans);
}

.ln-root[data-font="serif"] .ln-textarea,
.ln-root[data-font="serif"] .ln-preview {
  font-family: var(--ln-font-serif);
  font-size: 14.5px;
  line-height: 1.72;
}

.ln-root[data-font="mono"] .ln-textarea,
.ln-root[data-font="mono"] .ln-preview {
  font-family: var(--ln-font-mono);
  font-size: 12.5px;
  line-height: 1.65;
}

/* Rendered Markdown Preview */

.ln-preview {
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  padding: 13px 15px 28px;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--ln-text);
  overflow-wrap: anywhere;
}

.ln-preview > :first-child { margin-top: 0; }
.ln-preview > :last-child { margin-bottom: 0; }

.ln-preview h1,
.ln-preview h2,
.ln-preview h3,
.ln-preview h4 {
  margin: 1.15em 0 0.45em;
  font-family: var(--ln-font-sans);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.ln-preview h1 { font-size: 18px; }
.ln-preview h2 { font-size: 15.5px; padding-bottom: 4px; border-bottom: 1px solid var(--ln-border); }
.ln-preview h3 { font-size: 14px; color: var(--ln-note-accent); }
.ln-preview h4 { font-size: 13px; color: var(--ln-muted); }

.ln-preview p {
  margin: 0 0 0.8em;
}

.ln-preview strong { font-weight: 700; }
.ln-preview del { color: var(--ln-dim); }

.ln-preview a {
  color: var(--ln-note-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.ln-preview code {
  padding: 1px 5px;
  border: 1px solid var(--ln-border);
  border-radius: 5px;
  background: var(--ln-fill);
  font-family: var(--ln-font-mono);
  font-size: 0.88em;
}

.ln-preview blockquote {
  margin: 0.8em 0;
  padding: 6px 12px;
  border-left: 3px solid color-mix(in srgb, var(--ln-note-accent) 65%, var(--ln-border));
  border-radius: 0 var(--ln-radius-sm) var(--ln-radius-sm) 0;
  background: color-mix(in srgb, var(--ln-note-accent) 6%, var(--ln-fill));
  color: var(--ln-muted);
}

.ln-preview hr {
  margin: 1.2em 0;
  border: 0;
  border-top: 1px solid var(--ln-border);
}

.ln-preview ul,
.ln-preview ol {
  margin: 0 0 0.85em;
  padding-left: 20px;
}

.ln-preview li {
  margin: 0.25em 0;
}

.ln-preview ul.ln-md-task-list {
  list-style: none;
  padding-left: 0;
}

.ln-md-task {
  margin: 0.35em 0;
}

.ln-md-task-label {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}

.ln-md-checkbox {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.ln-md-checkbox-box {
  position: relative;
  width: 16px;
  height: 16px;
  margin-top: 3px;
  flex: 0 0 auto;
  border: 1.5px solid var(--ln-border-hover);
  border-radius: 4.5px;
  background: var(--ln-input-bg);
  transition: background 140ms ease, border-color 140ms ease, transform 140ms var(--ln-ease);
}

.ln-md-checkbox:checked + .ln-md-checkbox-box {
  border-color: var(--ln-note-accent);
  background: var(--ln-note-accent);
}

.ln-md-checkbox:checked + .ln-md-checkbox-box::after {
  content: "";
  position: absolute;
  left: 4px;
  top: 1px;
  width: 5px;
  height: 9px;
  border-right: 2px solid #fff;
  border-bottom: 2px solid #fff;
  transform: rotate(42deg);
}

.ln-md-checkbox:focus-visible + .ln-md-checkbox-box {
  outline: 2px solid var(--ln-note-accent);
  outline-offset: 2px;
}

.ln-md-task.is-done .ln-md-task-text {
  color: var(--ln-dim);
  text-decoration: line-through;
}

.ln-md-codewrap {
  margin: 0.85em 0;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-input-bg);
  overflow: hidden;
}

.ln-md-codehead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 10px;
  border-bottom: 1px solid var(--ln-border);
  background: var(--ln-fill);
}

.ln-md-codelang {
  font-family: var(--ln-font-mono);
  font-size: 10.5px;
  color: var(--ln-dim);
  text-transform: lowercase;
}

.ln-md-codecopy {
  appearance: none;
  padding: 2px 7px;
  border: 1px solid var(--ln-border);
  border-radius: 4px;
  background: transparent;
  color: var(--ln-muted);
  font-size: 10.5px;
  cursor: pointer;
}

.ln-md-codecopy:hover {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
}

.ln-md-codewrap pre {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
}

.ln-md-codewrap pre code {
  border: 0;
  padding: 0;
  background: transparent;
  font-size: 12px;
  line-height: 1.55;
}

.ln-md-empty {
  color: var(--ln-dim);
  font-style: italic;
}

/* Editor Footer */

.ln-editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 12px;
  border-top: 1px solid var(--ln-border);
  background: var(--ln-fill);
  color: var(--ln-dim);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.ln-footer-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ln-footer-sep {
  opacity: 0.4;
}

/* ── Container Query Adaptations ── */

@container notepad (max-width: 340px) {
  .ln-templates {
    grid-template-columns: 1fr;
  }

  .ln-mode-btn span:not(.ln-icon) {
    display: none;
  }

  .ln-save-text {
    display: none;
  }
}

/* ── Motion ── */

@keyframes ln-fade-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes ln-slide-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes ln-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.82); }
}

@media (prefers-reduced-motion: reduce) {
  .ln-root *, .ln-library, .ln-editor, .ln-banner {
    animation: none !important;
    transition: none !important;
  }
}
`;

// src/frontend.ts
var AUTOSAVE_DELAY_MS = 450;
var ACCENT_META = {
  default: { label: "Theme", color: "var(--ln-primary)" },
  violet: { label: "Violet", color: "var(--ln-swatch-violet)" },
  amber: { label: "Amber", color: "var(--ln-swatch-amber)" },
  emerald: { label: "Sage", color: "var(--ln-swatch-emerald)" },
  rose: { label: "Rose", color: "var(--ln-swatch-rose)" },
  sky: { label: "Sky", color: "var(--ln-swatch-sky)" }
};
var FONT_LABELS = {
  sans: "Sans",
  serif: "Editorial Serif",
  mono: "Monospace"
};
var SORT_LABELS = {
  updated: "Recently edited",
  created: "Date created",
  title: "Title (A–Z)"
};
var GUIDE_MARKDOWN = [
  "# Lumiverse Notepad",
  "",
  "A fast, distraction-free side-drawer notepad synced to your Lumiverse account.",
  "",
  "## Features",
  "- **Markdown & Interactive Checklists**: Switch between **Write** and **Preview** — check off `- [ ]` tasks directly in Preview mode.",
  "- **Chat-Linked Notes**: Link any note to the active chat and filter by **This Chat** to keep plot threads, prompts, or reminders right beside your conversation.",
  "- **Colors & Tags**: Color-code notes with 6 accent swatches and organize them with `#tags`.",
  "- **Safe Trash & Undo**: Deleted notes move to **Trash** first so you can restore them anytime.",
  "- **Import & Export**: Export individual notes as `.md` files or back up/import your notebook as JSON.",
  "",
  "## Keyboard Shortcuts",
  "- `/` in Library — Focus search",
  "- `Ctrl/Cmd + B` — **Bold**",
  "- `Ctrl/Cmd + I` — *Italic*",
  "- `Ctrl/Cmd + E` — `Inline code`",
  "- `Ctrl/Cmd + Shift + X` — ~~Strikethrough~~",
  "- `Ctrl/Cmd + Shift + P` — Toggle Write / Preview",
  "- `Ctrl/Cmd + S` — Save immediately",
  "- `Enter` on a list or checklist — Auto-continue item",
  "- `Tab` / `Shift + Tab` — Indent or outdent lines"
].join(`
`);
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className)
    node.className = className;
  if (text !== undefined)
    node.textContent = text;
  return node;
}
function icon(name) {
  const span = el("span", "ln-icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = ICONS[name];
  return span;
}
function iconBtn(iconName, label, onClick, extraClass = "") {
  const btn = el("button", `ln-icon-btn ${extraClass}`.trim());
  btn.type = "button";
  btn.title = label;
  btn.setAttribute("aria-label", label);
  btn.appendChild(icon(iconName));
  btn.addEventListener("click", onClick);
  return btn;
}
function createRequestId() {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
function safeActiveChat(ctx) {
  try {
    return ctx.getActiveChat();
  } catch {
    return { chatId: null, characterId: null };
  }
}
function triggerBrowserDownload(filename, content, mimeType) {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {}
}
async function copyTextToClipboard(text) {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
function setup(ctx) {
  ctx.deferReady();
  const cleanups = [];
  cleanups.push(ctx.dom.addStyle(NOTEPAD_CSS));
  const drawer = ctx.ui.registerDrawerTab({
    id: "notepad",
    title: "Lumiverse Notepad",
    shortName: "Notes",
    headerTitle: "Notepad",
    description: "Quick Markdown notepad with checklists, tags, and chat-linked notes",
    keywords: ["notepad", "notes", "memo", "scratchpad", "markdown", "checklist", "todo", "write"],
    iconSvg: NOTEPAD_DRAWER_ICON,
    guide: {
      title: "Lumiverse Notepad Guide",
      markdown: GUIDE_MARKDOWN
    }
  });
  cleanups.push(() => drawer.destroy());
  drawer.root.style.width = "100%";
  drawer.root.style.height = "100%";
  drawer.root.style.display = "flex";
  drawer.root.style.flexDirection = "column";
  drawer.root.style.minHeight = "0";
  const root = el("div", "ln-root");
  root.dataset.font = "sans";
  root.dataset.accent = "default";
  drawer.root.appendChild(root);
  cleanups.push(() => root.remove());
  let notebook = createEmptyNotebook();
  let hydrated = false;
  let activeChat = safeActiveChat(ctx);
  let activeView = "library";
  let openNoteId = null;
  let editorMode = "write";
  let scope = "all";
  let searchQuery = "";
  let accentFilter = null;
  let tagFilter = null;
  let saveState = "saved";
  let banner = null;
  let bannerTimer = null;
  const dirtyPatches = new Map;
  let autosaveTimer = null;
  const inflightRequests = new Set;
  let pendingFocusTarget = null;
  let activeEditorRefs = null;
  function post(payload) {
    ctx.sendToBackend(payload);
  }
  function clearBannerTimer() {
    if (bannerTimer) {
      clearTimeout(bannerTimer);
      bannerTimer = null;
    }
  }
  function showBanner(next, durationMs = 4500) {
    clearBannerTimer();
    banner = next;
    renderBannerSlot();
    if (durationMs > 0) {
      bannerTimer = setTimeout(() => {
        banner = null;
        renderBannerSlot();
      }, durationMs);
    }
  }
  function getOpenNote() {
    if (!openNoteId)
      return null;
    return notebook.notes.find((n) => n.id === openNoteId && n.trashedAt === null) ?? null;
  }
  function autoResizeTextarea(_ta) {}
  function updateSaveIndicator(next) {
    saveState = next;
    if (!activeEditorRefs)
      return;
    activeEditorRefs.savePill.dataset.state = next;
    activeEditorRefs.saveText.textContent = next === "saving" ? "Saving…" : next === "dirty" ? "Editing…" : next === "error" ? "Save failed" : "Saved";
  }
  function flushAutosave() {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    if (dirtyPatches.size === 0)
      return;
    updateSaveIndicator("saving");
    for (const [noteId, patch] of dirtyPatches.entries()) {
      const requestId = createRequestId();
      inflightRequests.add(requestId);
      post({ type: "update_note", requestId, noteId, patch });
    }
    dirtyPatches.clear();
  }
  function queueNotePatch(noteId, patch, immediate = false) {
    const idx = notebook.notes.findIndex((n) => n.id === noteId);
    if (idx === -1)
      return;
    const updatedNote = applyNotePatch(notebook.notes[idx], patch, Date.now());
    const nextNotes = [...notebook.notes];
    nextNotes[idx] = updatedNote;
    notebook = { ...notebook, notes: nextNotes };
    const existing = dirtyPatches.get(noteId) ?? {};
    dirtyPatches.set(noteId, { ...existing, ...patch });
    if (immediate) {
      flushAutosave();
    } else {
      updateSaveIndicator("dirty");
      if (autosaveTimer)
        clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(() => flushAutosave(), AUTOSAVE_DELAY_MS);
    }
  }
  function updatePreferences(patch) {
    notebook = {
      ...notebook,
      preferences: { ...notebook.preferences, ...patch }
    };
    root.dataset.font = notebook.preferences.font;
    post({ type: "update_preferences", patch });
  }
  function createNote(options) {
    flushAutosave();
    const template = NOTE_TEMPLATES.find((t) => t.id === (options?.templateId ?? "blank")) ?? NOTE_TEMPLATES[0];
    const targetChatId = options?.linkToActiveChat ? options.chatId ?? activeChat.chatId : options?.chatId ?? null;
    const targetCharId = options?.linkToActiveChat ? options.characterId ?? activeChat.characterId : options?.characterId ?? null;
    const id = createNoteId(ctx.uuid ? () => ctx.uuid.v4() : undefined);
    const draft = createNoteRecord({
      id,
      title: template.title,
      content: template.content,
      accent: template.accent,
      tags: [...template.tags],
      pinned: false,
      chatId: targetChatId,
      characterId: targetCharId
    });
    notebook = {
      ...notebook,
      notes: [draft, ...notebook.notes],
      preferences: { ...notebook.preferences, lastActiveNoteId: id }
    };
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({
      type: "create_note",
      requestId,
      note: {
        id: draft.id,
        title: draft.title,
        content: draft.content,
        accent: draft.accent,
        tags: draft.tags,
        pinned: draft.pinned,
        chatId: draft.chatId,
        characterId: draft.characterId
      }
    });
    openNoteId = id;
    editorMode = "write";
    activeView = "editor";
    pendingFocusTarget = template.title ? "body" : "title";
    render();
  }
  function openNote(noteId, mode = "write") {
    flushAutosave();
    const note = notebook.notes.find((n) => n.id === noteId && n.trashedAt === null);
    if (!note)
      return;
    openNoteId = note.id;
    editorMode = mode;
    activeView = "editor";
    if (notebook.preferences.lastActiveNoteId !== note.id) {
      updatePreferences({ lastActiveNoteId: note.id });
    }
    render();
  }
  function returnToLibrary() {
    flushAutosave();
    activeView = "library";
    openNoteId = null;
    activeEditorRefs = null;
    root.dataset.accent = "default";
    render();
  }
  function trashNote(noteId) {
    flushAutosave();
    const target = notebook.notes.find((n) => n.id === noteId);
    if (!target)
      return;
    const nextNotes = notebook.notes.map((n) => n.id === noteId ? { ...n, pinned: false, trashedAt: Date.now() } : n);
    notebook = { ...notebook, notes: nextNotes };
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "trash_note", requestId, noteId });
    if (openNoteId === noteId) {
      activeView = "library";
      openNoteId = null;
      activeEditorRefs = null;
      root.dataset.accent = "default";
    }
    render();
    showBanner({
      tone: "info",
      message: `Moved “${deriveDisplayTitle(target)}” to Trash`,
      undoNoteId: noteId
    });
  }
  function restoreNote(noteId) {
    const nextNotes = notebook.notes.map((n) => n.id === noteId ? { ...n, trashedAt: null, updatedAt: Date.now() } : n);
    notebook = { ...notebook, notes: nextNotes };
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "restore_note", requestId, noteId });
    if (scope === "trash" && !notebook.notes.some((n) => n.trashedAt !== null)) {
      scope = "all";
    }
    render();
    showBanner({ tone: "success", message: "Note restored." }, 2800);
  }
  async function deleteNoteForever(noteId) {
    const target = notebook.notes.find((n) => n.id === noteId);
    if (!target)
      return;
    const { confirmed } = await ctx.ui.showConfirm({
      title: "Delete Note Permanently",
      message: `Permanently delete “${deriveDisplayTitle(target)}”? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete Forever",
      cancelLabel: "Cancel"
    });
    if (!confirmed)
      return;
    notebook = { ...notebook, notes: notebook.notes.filter((n) => n.id !== noteId) };
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "delete_note_forever", requestId, noteId });
    if (scope === "trash" && !notebook.notes.some((n) => n.trashedAt !== null)) {
      scope = "all";
    }
    render();
  }
  async function emptyTrash() {
    const count = notebook.notes.filter((n) => n.trashedAt !== null).length;
    if (count === 0)
      return;
    const { confirmed } = await ctx.ui.showConfirm({
      title: "Empty Trash",
      message: `Permanently delete ${count} trashed ${count === 1 ? "note" : "notes"}? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Empty Trash",
      cancelLabel: "Cancel"
    });
    if (!confirmed)
      return;
    notebook = { ...notebook, notes: notebook.notes.filter((n) => n.trashedAt === null) };
    scope = "all";
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "empty_trash", requestId });
    render();
    showBanner({ tone: "info", message: "Trash emptied." }, 2600);
  }
  function duplicateNote(noteId) {
    flushAutosave();
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "duplicate_note", requestId, noteId });
  }
  function exportSingleNote(note) {
    const md = serializeNoteToMarkdown(note);
    const filename = `${slugifyFilename(deriveDisplayTitle(note))}.md`;
    triggerBrowserDownload(filename, md, "text/markdown;charset=utf-8");
    showBanner({ tone: "success", message: `Exported ${filename}` }, 2600);
  }
  function exportAllNotes() {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      version: 1,
      notes: notebook.notes.filter((n) => n.trashedAt === null)
    }, null, 2);
    const datePart = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(`lumiverse-notepad-backup-${datePart}.json`, payload, "application/json;charset=utf-8");
    showBanner({ tone: "success", message: "Exported notebook backup (.json)" }, 2800);
  }
  async function importNotesFromPicker() {
    const decoder = new TextDecoder;
    const imported = [];
    try {
      if (ctx.uploads?.pickFile) {
        const files = await ctx.uploads.pickFile({
          accept: [".md", ".markdown", ".txt", ".json", "text/markdown", "text/plain", "application/json"],
          multiple: true,
          maxSizeBytes: 2 * 1024 * 1024
        });
        for (const file of files) {
          const text = decoder.decode(file.bytes);
          imported.push(...parseImportedFile(file.name, text));
        }
      } else {
        const files = await new Promise((resolve) => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = ".md,.markdown,.txt,.json";
          input.multiple = true;
          input.addEventListener("change", () => resolve(Array.from(input.files ?? [])));
          input.click();
        });
        for (const file of files) {
          const text = await file.text();
          imported.push(...parseImportedFile(file.name, text));
        }
      }
    } catch {
      return;
    }
    if (imported.length === 0)
      return;
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "import_notes", requestId, notes: imported });
  }
  const bannerSlot = el("div", "ln-banner-slot");
  const viewSlot = el("div", "ln-view-slot");
  root.append(bannerSlot, viewSlot);
  function renderBannerSlot() {
    bannerSlot.replaceChildren();
    if (!banner)
      return;
    const current = banner;
    const box = el("div", "ln-banner");
    box.dataset.tone = current.tone;
    box.setAttribute("role", "status");
    const copy = el("span", "ln-banner-copy", current.message);
    const actions = el("div", "ln-banner-actions");
    if (current.undoNoteId) {
      const undoId = current.undoNoteId;
      const undoBtn = el("button", "ln-btn ln-btn-sm", "Undo");
      undoBtn.type = "button";
      undoBtn.addEventListener("click", () => {
        banner = null;
        clearBannerTimer();
        renderBannerSlot();
        restoreNote(undoId);
      });
      actions.appendChild(undoBtn);
    }
    const dismissBtn = iconBtn("close", "Dismiss", () => {
      banner = null;
      clearBannerTimer();
      renderBannerSlot();
    });
    dismissBtn.style.width = "24px";
    dismissBtn.style.height = "24px";
    actions.appendChild(dismissBtn);
    box.append(copy, actions);
    bannerSlot.appendChild(box);
  }
  async function openLibraryMenu(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const { selectedKey } = await ctx.ui.showContextMenu({
      position: { x: rect.left, y: rect.bottom + 6 },
      items: [
        { key: "tpl:scratchpad", label: "New Session Notes" },
        { key: "tpl:checklist", label: "New Checklist" },
        { key: "tpl:outline", label: "New Scene Outline" },
        { key: "div1", label: "", type: "divider" },
        { key: "sort:updated", label: `Sort: ${SORT_LABELS.updated}`, active: notebook.preferences.sortBy === "updated" },
        { key: "sort:created", label: `Sort: ${SORT_LABELS.created}`, active: notebook.preferences.sortBy === "created" },
        { key: "sort:title", label: `Sort: ${SORT_LABELS.title}`, active: notebook.preferences.sortBy === "title" },
        { key: "div2", label: "", type: "divider" },
        { key: "import", label: "Import (.md / .txt / .json)" },
        { key: "export_all", label: "Export All Backup (.json)", disabled: notebook.notes.filter((n) => n.trashedAt === null).length === 0 }
      ]
    });
    if (!selectedKey)
      return;
    if (selectedKey.startsWith("tpl:")) {
      const templateId = selectedKey.slice(4);
      createNote({ templateId, linkToActiveChat: scope === "chat" && Boolean(activeChat.chatId) });
    } else if (selectedKey.startsWith("sort:")) {
      const sortBy = selectedKey.slice(5);
      updatePreferences({ sortBy });
      render();
    } else if (selectedKey === "import") {
      importNotesFromPicker();
    } else if (selectedKey === "export_all") {
      exportAllNotes();
    }
  }
  async function openNoteCardMenu(note, x, y) {
    const isTrashed = note.trashedAt !== null;
    const isLinkedHere = Boolean(activeChat.chatId && note.chatId === activeChat.chatId);
    const items = isTrashed ? [
      { key: "restore", label: "Restore Note" },
      { key: "div1", label: "", type: "divider" },
      { key: "delete_forever", label: "Delete Forever", danger: true }
    ] : [
      { key: "open", label: "Open" },
      { key: "preview", label: "Open in Preview" },
      { key: "pin", label: note.pinned ? "Unpin Note" : "Pin Note" },
      ...activeChat.chatId ? [{ key: "toggle_chat", label: isLinkedHere ? "Unlink from This Chat" : "Link to This Chat" }] : note.chatId ? [{ key: "unlink_chat", label: "Unlink from Chat" }] : [],
      { key: "div1", label: "", type: "divider" },
      { key: "copy", label: "Copy Markdown" },
      { key: "export", label: "Export .md" },
      { key: "duplicate", label: "Duplicate" },
      { key: "div2", label: "", type: "divider" },
      { key: "trash", label: "Move to Trash", danger: true }
    ];
    const { selectedKey } = await ctx.ui.showContextMenu({
      position: { x, y },
      items
    });
    if (!selectedKey)
      return;
    switch (selectedKey) {
      case "open":
        openNote(note.id, "write");
        break;
      case "preview":
        openNote(note.id, "preview");
        break;
      case "pin":
        queueNotePatch(note.id, { pinned: !note.pinned }, true);
        render();
        break;
      case "toggle_chat":
        queueNotePatch(note.id, isLinkedHere ? { chatId: null, characterId: null } : { chatId: activeChat.chatId, characterId: activeChat.characterId }, true);
        render();
        break;
      case "unlink_chat":
        queueNotePatch(note.id, { chatId: null, characterId: null }, true);
        render();
        break;
      case "copy": {
        const ok = await copyTextToClipboard(serializeNoteToMarkdown(note));
        showBanner({
          tone: ok ? "success" : "error",
          message: ok ? "Copied note to clipboard." : "Could not copy to clipboard."
        }, 2400);
        break;
      }
      case "export":
        exportSingleNote(note);
        break;
      case "duplicate":
        duplicateNote(note.id);
        break;
      case "trash":
        trashNote(note.id);
        break;
      case "restore":
        restoreNote(note.id);
        break;
      case "delete_forever":
        deleteNoteForever(note.id);
        break;
    }
  }
  async function openEditorMenu(event) {
    const note = getOpenNote();
    if (!note)
      return;
    const rect = event.currentTarget.getBoundingClientRect();
    const { selectedKey } = await ctx.ui.showContextMenu({
      position: { x: rect.left, y: rect.bottom + 6 },
      items: [
        { key: "copy", label: "Copy Markdown" },
        { key: "export", label: "Export as .md" },
        { key: "duplicate", label: "Duplicate Note" },
        { key: "div1", label: "", type: "divider" },
        { key: "font:sans", label: `Font: ${FONT_LABELS.sans}`, active: notebook.preferences.font === "sans" },
        { key: "font:serif", label: `Font: ${FONT_LABELS.serif}`, active: notebook.preferences.font === "serif" },
        { key: "font:mono", label: `Font: ${FONT_LABELS.mono}`, active: notebook.preferences.font === "mono" },
        {
          key: "toggle_bar",
          label: notebook.preferences.showFormattingBar ? "Hide Formatting Bar" : "Show Formatting Bar"
        },
        { key: "div2", label: "", type: "divider" },
        { key: "trash", label: "Move to Trash", danger: true }
      ]
    });
    if (!selectedKey)
      return;
    if (selectedKey === "copy") {
      const ok = await copyTextToClipboard(serializeNoteToMarkdown(note));
      showBanner({
        tone: ok ? "success" : "error",
        message: ok ? "Copied note to clipboard." : "Could not copy to clipboard."
      }, 2400);
    } else if (selectedKey === "export") {
      exportSingleNote(note);
    } else if (selectedKey === "duplicate") {
      duplicateNote(note.id);
    } else if (selectedKey.startsWith("font:")) {
      const font = selectedKey.slice(5);
      updatePreferences({ font });
      if (activeEditorRefs)
        autoResizeTextarea(activeEditorRefs.textarea);
    } else if (selectedKey === "toggle_bar") {
      const next = !notebook.preferences.showFormattingBar;
      updatePreferences({ showFormattingBar: next });
      if (activeEditorRefs) {
        activeEditorRefs.formatBar.hidden = !next || editorMode !== "write";
      }
    } else if (selectedKey === "trash") {
      trashNote(note.id);
    }
  }
  function renderNoteCard(note) {
    const isTrashed = note.trashedAt !== null;
    const card = el("div", `ln-card${note.pinned ? " is-pinned" : ""}`);
    card.dataset.accent = note.accent;
    card.dataset.noteId = note.id;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", deriveDisplayTitle(note));
    const openCard = () => {
      if (!isTrashed)
        openNote(note.id, "write");
    };
    card.addEventListener("click", (e) => {
      if (e.target.closest("button"))
        return;
      openCard();
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openCard();
      }
    });
    card.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      openNoteCardMenu(note, e.clientX, e.clientY);
    });
    const top = el("div", "ln-card-top");
    const title = el("h3", "ln-card-title", deriveDisplayTitle(note));
    const actions = el("div", "ln-card-actions");
    if (isTrashed) {
      actions.append(iconBtn("restore", "Restore note", (e) => {
        e.stopPropagation();
        restoreNote(note.id);
      }), iconBtn("trash", "Delete permanently", (e) => {
        e.stopPropagation();
        deleteNoteForever(note.id);
      }, "is-danger"));
    } else {
      const pinButton = iconBtn(note.pinned ? "pinFilled" : "pin", note.pinned ? "Unpin note" : "Pin note", (e) => {
        e.stopPropagation();
        queueNotePatch(note.id, { pinned: !note.pinned }, true);
        render();
      }, note.pinned ? "is-active" : "");
      const moreButton = iconBtn("more", "Note actions", (e) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        openNoteCardMenu(note, rect.left, rect.bottom + 4);
      });
      actions.append(pinButton, moreButton);
    }
    top.append(title, actions);
    const snippet = el("p", "ln-card-snippet", buildNoteSnippet(note));
    const meta = el("div", "ln-card-meta");
    const badges = el("div", "ln-card-badges");
    if (note.chatId) {
      const isCurrentChat = activeChat.chatId === note.chatId;
      const chatBadge = el("span", `ln-badge${isCurrentChat ? " ln-badge-chat" : ""}`);
      chatBadge.append(icon("chat"), document.createTextNode(isCurrentChat ? "This chat" : "Chat note"));
      badges.appendChild(chatBadge);
    }
    const checklist = countChecklistItems(note.content);
    if (checklist.total > 0) {
      const allDone = checklist.completed === checklist.total;
      const taskBadge = el("span", `ln-badge${allDone ? " ln-badge-done" : ""}`);
      taskBadge.append(icon("checklist"), document.createTextNode(`${checklist.completed}/${checklist.total}`));
      badges.appendChild(taskBadge);
    }
    for (const tag of note.tags.slice(0, 3)) {
      badges.appendChild(el("span", "ln-badge", `#${tag}`));
    }
    if (note.tags.length > 3) {
      badges.appendChild(el("span", "ln-badge", `+${note.tags.length - 3}`));
    }
    const time = el("span", "ln-card-time", formatRelativeTime(isTrashed ? note.trashedAt ?? note.updatedAt : note.updatedAt));
    meta.append(badges, time);
    card.append(top, snippet, meta);
    return card;
  }
  function renderLibrary() {
    activeEditorRefs = null;
    root.dataset.accent = "default";
    root.dataset.font = notebook.preferences.font;
    const liveNotes = notebook.notes.filter((n) => n.trashedAt === null);
    const trashedNotes = notebook.notes.filter((n) => n.trashedAt !== null);
    const chatNotes = activeChat.chatId ? liveNotes.filter((n) => n.chatId === activeChat.chatId) : [];
    const pinnedNotes = liveNotes.filter((n) => n.pinned);
    if (scope === "trash" && trashedNotes.length === 0) {
      scope = "all";
    }
    const lib = el("div", "ln-library");
    const header = el("div", "ln-lib-header");
    const brand = el("div", "ln-brand");
    const mark = el("div", "ln-brand-mark");
    mark.innerHTML = NOTEPAD_DRAWER_ICON;
    const brandText = el("div", "ln-brand-text");
    const titleRow = el("div", "ln-brand-title-row");
    titleRow.append(el("h2", "ln-brand-title", "Notepad"), el("span", "ln-count-pill", String(liveNotes.length)));
    const subCopy = activeChat.chatId ? `${chatNotes.length} linked to this chat` : hydrated ? SORT_LABELS[notebook.preferences.sortBy] : "Syncing notebook…";
    brandText.append(titleRow, el("span", "ln-brand-sub", subCopy));
    brand.append(mark, brandText);
    const headerActions = el("div", "ln-header-actions");
    const newBtn = el("button", "ln-btn ln-btn-primary");
    newBtn.type = "button";
    newBtn.append(icon("plus"), el("span", undefined, "New"));
    newBtn.title = "Create a new note";
    newBtn.addEventListener("click", () => {
      createNote({ linkToActiveChat: scope === "chat" && Boolean(activeChat.chatId) });
    });
    const menuBtn = iconBtn("more", "Templates, sort, import & backup", (e) => {
      openLibraryMenu(e);
    });
    headerActions.append(newBtn, menuBtn);
    header.append(brand, headerActions);
    lib.appendChild(header);
    const searchWrap = el("div", "ln-search-wrap");
    const searchIcon = icon("search");
    searchIcon.classList.add("ln-search-icon");
    const searchInput = el("input", "ln-search-input");
    searchInput.type = "search";
    searchInput.placeholder = "Search notes, tags, or text…";
    searchInput.value = searchQuery;
    searchInput.setAttribute("aria-label", "Search notes");
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      renderLibraryListOnly(listHost);
      clearBtn.hidden = searchQuery.length === 0;
      kbdHint.hidden = searchQuery.length > 0;
    });
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && searchQuery) {
        e.stopPropagation();
        searchQuery = "";
        searchInput.value = "";
        clearBtn.hidden = true;
        kbdHint.hidden = false;
        renderLibraryListOnly(listHost);
      }
    });
    const clearBtn = iconBtn("close", "Clear search", () => {
      searchQuery = "";
      searchInput.value = "";
      clearBtn.hidden = true;
      kbdHint.hidden = false;
      searchInput.focus();
      renderLibraryListOnly(listHost);
    }, "ln-search-clear");
    clearBtn.hidden = searchQuery.length === 0;
    const kbdHint = el("span", "ln-search-kbd", "/");
    kbdHint.hidden = searchQuery.length > 0;
    searchWrap.append(searchIcon, searchInput, clearBtn, kbdHint);
    lib.appendChild(searchWrap);
    const scopeBar = el("div", "ln-scope-bar");
    const scopes = el("div", "ln-scopes");
    scopes.setAttribute("role", "tablist");
    const addScopePill = (id, label, count, showLiveDot = false) => {
      const btn = el("button", `ln-scope-pill${scope === id ? " is-active" : ""}`);
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(scope === id));
      if (showLiveDot)
        btn.appendChild(el("span", "ln-live-dot"));
      btn.appendChild(el("span", undefined, label));
      if (count > 0) {
        btn.appendChild(el("span", "ln-scope-count", String(count)));
      }
      btn.addEventListener("click", () => {
        scope = id;
        render();
      });
      scopes.appendChild(btn);
    };
    addScopePill("all", "All", liveNotes.length);
    if (activeChat.chatId) {
      addScopePill("chat", "This Chat", chatNotes.length, true);
    } else if (scope === "chat") {
      scope = "all";
    }
    addScopePill("pinned", "Pinned", pinnedNotes.length);
    if (trashedNotes.length > 0) {
      addScopePill("trash", "Trash", trashedNotes.length);
    }
    scopeBar.appendChild(scopes);
    lib.appendChild(scopeBar);
    const allTags = collectAllTags(notebook.notes);
    if (liveNotes.length > 0 && scope !== "trash") {
      const filterRow = el("div", "ln-filter-row");
      const swatches = el("div", "ln-swatch-row");
      swatches.setAttribute("role", "group");
      swatches.setAttribute("aria-label", "Filter by color");
      for (const accent of NOTE_ACCENTS) {
        const dot = el("button", `ln-swatch-dot${accentFilter === accent ? " is-active" : ""}`);
        dot.type = "button";
        dot.style.setProperty("--dot-color", ACCENT_META[accent].color);
        dot.title = accentFilter === accent ? `Clear ${ACCENT_META[accent].label} filter` : `Filter: ${ACCENT_META[accent].label}`;
        dot.setAttribute("aria-label", dot.title);
        dot.addEventListener("click", () => {
          accentFilter = accentFilter === accent ? null : accent;
          render();
        });
        swatches.appendChild(dot);
      }
      filterRow.appendChild(swatches);
      if (allTags.length > 0) {
        const tagRail = el("div", "ln-tag-rail");
        for (const entry of allTags.slice(0, 8)) {
          const pill = el("button", `ln-tag-filter${tagFilter === entry.tag ? " is-active" : ""}`, `#${entry.tag}`);
          pill.type = "button";
          pill.addEventListener("click", () => {
            tagFilter = tagFilter === entry.tag ? null : entry.tag;
            render();
          });
          tagRail.appendChild(pill);
        }
        filterRow.appendChild(tagRail);
      }
      lib.appendChild(filterRow);
    }
    if (scope === "trash" && trashedNotes.length > 0) {
      const trashBar = el("div", "ln-trash-bar");
      trashBar.appendChild(el("span", undefined, `${trashedNotes.length} ${trashedNotes.length === 1 ? "note" : "notes"} in Trash`));
      const emptyBtn = el("button", "ln-btn ln-btn-danger ln-btn-sm", "Empty Trash");
      emptyBtn.type = "button";
      emptyBtn.addEventListener("click", () => void emptyTrash());
      trashBar.appendChild(emptyBtn);
      lib.appendChild(trashBar);
    }
    const listHost = el("div", "ln-notes-list");
    renderLibraryListOnly(listHost);
    lib.appendChild(listHost);
    viewSlot.replaceChildren(lib);
    if (pendingFocusTarget === "search") {
      pendingFocusTarget = null;
      requestAnimationFrame(() => searchInput.focus());
    }
  }
  function renderLibraryListOnly(listHost) {
    listHost.replaceChildren();
    const visible = filterAndSortNotes(notebook.notes, {
      scope,
      activeChatId: activeChat.chatId,
      query: searchQuery,
      accentFilter: scope === "trash" ? null : accentFilter,
      tagFilter: scope === "trash" ? null : tagFilter,
      sortBy: notebook.preferences.sortBy
    });
    if (visible.length === 0) {
      listHost.appendChild(renderEmptyState());
      return;
    }
    if (scope === "all" && !searchQuery.trim() && !accentFilter && !tagFilter) {
      const pinned = visible.filter((n) => n.pinned);
      const unpinned = visible.filter((n) => !n.pinned);
      if (pinned.length > 0) {
        const pinnedLabel = el("div", "ln-group-label");
        pinnedLabel.append(icon("pinFilled"), el("span", undefined, "Pinned"));
        listHost.appendChild(pinnedLabel);
        for (const note of pinned)
          listHost.appendChild(renderNoteCard(note));
      }
      if (unpinned.length > 0) {
        if (pinned.length > 0) {
          listHost.appendChild(el("div", "ln-group-label", "Recent"));
        }
        for (const note of unpinned)
          listHost.appendChild(renderNoteCard(note));
      }
      return;
    }
    for (const note of visible) {
      listHost.appendChild(renderNoteCard(note));
    }
  }
  function renderEmptyState() {
    const hasFilters = Boolean(searchQuery.trim() || accentFilter || tagFilter);
    const liveCount = notebook.notes.filter((n) => n.trashedAt === null).length;
    const box = el("div", "ln-empty");
    const glyph = el("div", "ln-empty-glyph");
    glyph.innerHTML = scope === "chat" ? ICONS.chat : hasFilters ? ICONS.search : NOTEPAD_DRAWER_ICON;
    if (hasFilters) {
      box.append(glyph, el("h3", "ln-empty-title", "No matching notes"), el("p", "ln-empty-copy", "Try a different search term or clear your active color/tag filters."));
      const resetBtn = el("button", "ln-btn", "Clear filters");
      resetBtn.type = "button";
      resetBtn.addEventListener("click", () => {
        searchQuery = "";
        accentFilter = null;
        tagFilter = null;
        render();
      });
      box.appendChild(resetBtn);
      return box;
    }
    if (scope === "chat") {
      box.append(glyph, el("h3", "ln-empty-title", "No notes for this chat yet"), el("p", "ln-empty-copy", "Keep plot details, character reminders, or checklists linked directly to this conversation."));
      const chatNoteBtn = el("button", "ln-btn ln-btn-primary");
      chatNoteBtn.type = "button";
      chatNoteBtn.append(icon("plus"), el("span", undefined, "New note for this chat"));
      chatNoteBtn.addEventListener("click", () => createNote({ linkToActiveChat: true }));
      box.appendChild(chatNoteBtn);
      return box;
    }
    if (scope === "pinned") {
      box.append(glyph, el("h3", "ln-empty-title", "No pinned notes"), el("p", "ln-empty-copy", "Pin important notes to keep them anchored at the top of your library."));
      return box;
    }
    if (liveCount === 0) {
      box.append(glyph, el("h3", "ln-empty-title", "Your quiet side-drawer notepad"), el("p", "ln-empty-copy", "Jot down ideas, track story threads, or build interactive checklists — synced automatically to your account."));
      const templates = el("div", "ln-templates");
      for (const tpl of NOTE_TEMPLATES) {
        const card = el("button", "ln-template-card");
        card.type = "button";
        card.append(el("strong", undefined, tpl.label), el("span", undefined, tpl.subtitle));
        card.addEventListener("click", () => createNote({ templateId: tpl.id }));
        templates.appendChild(card);
      }
      box.appendChild(templates);
      return box;
    }
    box.append(glyph, el("h3", "ln-empty-title", "Nothing here yet"));
    return box;
  }
  function refreshEditorMetrics(note) {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id)
      return;
    const metrics = computeTextMetrics(note.content);
    const checklist = countChecklistItems(note.content);
    const parts = [
      `${metrics.words} ${metrics.words === 1 ? "word" : "words"}`,
      `${metrics.characters} chars`
    ];
    if (checklist.total > 0) {
      parts.push(`✓ ${checklist.completed}/${checklist.total}`);
    } else if (metrics.readingMinutes > 0) {
      parts.push(`${metrics.readingMinutes} min read`);
    }
    activeEditorRefs.footerMetrics.replaceChildren();
    parts.forEach((part, idx) => {
      if (idx > 0)
        activeEditorRefs.footerMetrics.appendChild(el("span", "ln-footer-sep", "·"));
      activeEditorRefs.footerMetrics.appendChild(el("span", undefined, part));
    });
    activeEditorRefs.footerUpdated.textContent = formatRelativeTime(note.updatedAt);
  }
  function refreshEditorPreview(note) {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id)
      return;
    const fragment = renderMarkdownToFragment(note.content, document, {
      onToggleCheckbox: (lineIndex) => {
        const latest = getOpenNote();
        if (!latest)
          return;
        const nextContent = toggleCheckboxAtLine(latest.content, lineIndex);
        if (nextContent === latest.content)
          return;
        queueNotePatch(latest.id, { content: nextContent }, true);
        if (activeEditorRefs && activeEditorRefs.noteId === latest.id) {
          activeEditorRefs.textarea.value = nextContent;
          const updated = getOpenNote();
          if (updated) {
            refreshEditorPreview(updated);
            refreshEditorMetrics(updated);
          }
        }
      },
      onCopyCode: (code, button) => {
        copyTextToClipboard(code).then((ok) => {
          button.textContent = ok ? "Copied" : "Error";
          setTimeout(() => {
            button.textContent = "Copy";
          }, 1400);
        });
      }
    });
    activeEditorRefs.previewHost.replaceChildren(fragment);
  }
  function refreshEditorTags(note) {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id)
      return;
    const wrap = activeEditorRefs.tagsWrap;
    wrap.replaceChildren();
    for (const tag of note.tags) {
      const chip = el("span", "ln-tag-chip");
      chip.appendChild(document.createTextNode(`#${tag}`));
      const removeBtn = el("button", undefined, "×");
      removeBtn.type = "button";
      removeBtn.setAttribute("aria-label", `Remove tag ${tag}`);
      removeBtn.addEventListener("click", () => {
        const current = getOpenNote();
        if (!current)
          return;
        const nextTags = current.tags.filter((t) => t !== tag);
        queueNotePatch(current.id, { tags: nextTags }, true);
        const updated = getOpenNote();
        if (updated)
          refreshEditorTags(updated);
      });
      chip.appendChild(removeBtn);
      wrap.appendChild(chip);
    }
    if (note.tags.length < 12) {
      const tagInput = el("input", "ln-tag-input");
      tagInput.type = "text";
      tagInput.placeholder = "+ tag";
      tagInput.setAttribute("aria-label", "Add tag");
      const commitTag = () => {
        const cleaned = sanitizeTag(tagInput.value);
        tagInput.value = "";
        if (!cleaned)
          return;
        const current = getOpenNote();
        if (!current || current.tags.includes(cleaned))
          return;
        queueNotePatch(current.id, { tags: [...current.tags, cleaned] }, true);
        const updated = getOpenNote();
        if (updated)
          refreshEditorTags(updated);
      };
      tagInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === ",") {
          e.preventDefault();
          commitTag();
        } else if (e.key === "Escape") {
          tagInput.value = "";
          tagInput.blur();
        }
      });
      tagInput.addEventListener("blur", commitTag);
      wrap.appendChild(tagInput);
    }
  }
  function refreshEditorSwatches(note) {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id)
      return;
    const row = activeEditorRefs.swatchRow;
    row.replaceChildren();
    for (const accent of NOTE_ACCENTS) {
      const dot = el("button", `ln-swatch-dot${note.accent === accent ? " is-active" : ""}`);
      dot.type = "button";
      dot.style.setProperty("--dot-color", ACCENT_META[accent].color);
      dot.title = `Accent: ${ACCENT_META[accent].label}`;
      dot.setAttribute("aria-label", dot.title);
      dot.addEventListener("click", () => {
        const current = getOpenNote();
        if (!current)
          return;
        root.dataset.accent = accent;
        queueNotePatch(current.id, { accent }, true);
        const updated = getOpenNote();
        if (updated)
          refreshEditorSwatches(updated);
      });
      row.appendChild(dot);
    }
  }
  function refreshEditorChatButton(note) {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id)
      return;
    const btn = activeEditorRefs.chatBtn;
    const isLinkedHere = Boolean(activeChat.chatId && note.chatId === activeChat.chatId);
    const isLinkedOther = Boolean(note.chatId && note.chatId !== activeChat.chatId);
    btn.classList.toggle("is-active", isLinkedHere || isLinkedOther);
    btn.hidden = !activeChat.chatId && !note.chatId;
    btn.title = isLinkedHere ? "Linked to this chat (click to unlink)" : isLinkedOther ? activeChat.chatId ? "Linked to another chat (click to link to this chat)" : "Linked to a chat (click to unlink)" : "Link note to current chat";
    btn.setAttribute("aria-label", btn.title);
  }
  function setEditorMode(mode) {
    editorMode = mode;
    const note = getOpenNote();
    if (!activeEditorRefs || !note)
      return;
    const isWrite = mode === "write";
    activeEditorRefs.writeModeBtn.classList.toggle("is-active", isWrite);
    activeEditorRefs.previewModeBtn.classList.toggle("is-active", !isWrite);
    activeEditorRefs.textarea.hidden = !isWrite;
    activeEditorRefs.previewHost.hidden = isWrite;
    activeEditorRefs.formatBar.hidden = !isWrite || !notebook.preferences.showFormattingBar;
    if (!isWrite) {
      refreshEditorPreview(note);
    } else {
      requestAnimationFrame(() => {
        if (!activeEditorRefs)
          return;
        autoResizeTextarea(activeEditorRefs.textarea);
        activeEditorRefs.textarea.focus();
      });
    }
  }
  function runTextareaEdit(action) {
    const note = getOpenNote();
    if (!activeEditorRefs || !note)
      return;
    const ta = activeEditorRefs.textarea;
    const result = applyFormatAction(ta.value, ta.selectionStart, ta.selectionEnd, action);
    ta.value = result.value;
    ta.focus();
    ta.setSelectionRange(result.selectionStart, result.selectionEnd);
    autoResizeTextarea(ta);
    queueNotePatch(note.id, { content: result.value });
    const updated = getOpenNote();
    if (updated)
      refreshEditorMetrics(updated);
  }
  function renderEditor() {
    const note = getOpenNote();
    if (!note) {
      returnToLibrary();
      return;
    }
    root.dataset.accent = note.accent;
    root.dataset.font = notebook.preferences.font;
    const shell = el("div", "ln-editor");
    const topbar = el("div", "ln-editor-topbar");
    const topLeft = el("div", "ln-editor-top-left");
    const backBtn = el("button", "ln-btn ln-btn-ghost ln-btn-sm ln-back-btn");
    backBtn.type = "button";
    backBtn.append(icon("back"), el("span", undefined, "Notes"));
    backBtn.title = "Back to library";
    backBtn.addEventListener("click", returnToLibrary);
    const savePill = el("span", "ln-save-pill");
    savePill.dataset.state = saveState;
    const saveDot = el("span", "ln-save-dot");
    const saveText = el("span", "ln-save-text", saveState === "saving" ? "Saving…" : saveState === "dirty" ? "Editing…" : "Saved");
    savePill.append(saveDot, saveText);
    topLeft.append(backBtn, savePill);
    const topRight = el("div", "ln-editor-top-right");
    const modeSwitch = el("div", "ln-mode-switch");
    modeSwitch.setAttribute("role", "tablist");
    const writeModeBtn = el("button", `ln-mode-btn${editorMode === "write" ? " is-active" : ""}`);
    writeModeBtn.type = "button";
    writeModeBtn.append(icon("edit"), el("span", undefined, "Write"));
    writeModeBtn.title = "Write mode (Ctrl/Cmd+Shift+P)";
    writeModeBtn.addEventListener("click", () => setEditorMode("write"));
    const previewModeBtn = el("button", `ln-mode-btn${editorMode === "preview" ? " is-active" : ""}`);
    previewModeBtn.type = "button";
    previewModeBtn.append(icon("eye"), el("span", undefined, "Preview"));
    previewModeBtn.title = "Preview mode (Ctrl/Cmd+Shift+P)";
    previewModeBtn.addEventListener("click", () => setEditorMode("preview"));
    modeSwitch.append(writeModeBtn, previewModeBtn);
    const pinBtn = iconBtn(note.pinned ? "pinFilled" : "pin", note.pinned ? "Unpin note" : "Pin note", () => {
      const current = getOpenNote();
      if (!current)
        return;
      const nextPinned = !current.pinned;
      queueNotePatch(current.id, { pinned: nextPinned }, true);
      pinBtn.classList.toggle("is-active", nextPinned);
      pinBtn.replaceChildren(icon(nextPinned ? "pinFilled" : "pin"));
      pinBtn.title = nextPinned ? "Unpin note" : "Pin note";
    }, note.pinned ? "is-active" : "");
    const chatBtn = iconBtn("chat", "Link note to current chat", () => {
      const current = getOpenNote();
      if (!current)
        return;
      const isLinkedHere = Boolean(activeChat.chatId && current.chatId === activeChat.chatId);
      if (isLinkedHere || !activeChat.chatId && current.chatId) {
        queueNotePatch(current.id, { chatId: null, characterId: null }, true);
        showBanner({ tone: "info", message: "Unlinked note from chat." }, 2200);
      } else if (activeChat.chatId) {
        queueNotePatch(current.id, { chatId: activeChat.chatId, characterId: activeChat.characterId }, true);
        showBanner({ tone: "success", message: "Linked note to current chat." }, 2200);
      }
      const updated = getOpenNote();
      if (updated)
        refreshEditorChatButton(updated);
    });
    const moreBtn = iconBtn("more", "More note options", (e) => void openEditorMenu(e));
    topRight.append(modeSwitch, pinBtn, chatBtn, moreBtn);
    topbar.append(topLeft, topRight);
    const head = el("div", "ln-editor-head");
    const titleInput = el("input", "ln-title-input");
    titleInput.type = "text";
    titleInput.value = note.title;
    titleInput.placeholder = "Untitled note";
    titleInput.setAttribute("aria-label", "Note title");
    titleInput.addEventListener("input", () => {
      const current = getOpenNote();
      if (!current)
        return;
      queueNotePatch(current.id, { title: titleInput.value });
    });
    titleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (editorMode !== "write")
          setEditorMode("write");
        textarea.focus();
      }
    });
    const metaRibbon = el("div", "ln-meta-ribbon");
    const tagsWrap = el("div", "ln-tags-wrap");
    const swatchRow = el("div", "ln-swatch-row");
    swatchRow.setAttribute("role", "group");
    swatchRow.setAttribute("aria-label", "Note accent color");
    metaRibbon.append(tagsWrap, swatchRow);
    head.append(titleInput, metaRibbon);
    const formatBar = el("div", "ln-format-bar");
    formatBar.hidden = editorMode !== "write" || !notebook.preferences.showFormattingBar;
    const formatItems = [
      { action: "bold", icon: "bold", label: "Bold (Ctrl/Cmd+B)" },
      { action: "italic", icon: "italic", label: "Italic (Ctrl/Cmd+I)" },
      { action: "strike", icon: "strike", label: "Strikethrough (Ctrl/Cmd+Shift+X)" },
      { action: "code", icon: "code", label: "Inline code (Ctrl/Cmd+E)" },
      { sep: true },
      { action: "heading", icon: "heading", label: "Heading" },
      { action: "bullet", icon: "bullet", label: "Bullet list" },
      { action: "checklist", icon: "checklist", label: "Checklist item" },
      { action: "quote", icon: "quote", label: "Blockquote" },
      { action: "divider", icon: "divider", label: "Horizontal divider" }
    ];
    for (const item of formatItems) {
      if ("sep" in item) {
        formatBar.appendChild(el("span", "ln-fmt-sep"));
        continue;
      }
      const btn = el("button", "ln-fmt-btn");
      btn.type = "button";
      btn.title = item.label;
      btn.setAttribute("aria-label", item.label);
      btn.appendChild(icon(item.icon));
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => runTextareaEdit(item.action));
      formatBar.appendChild(btn);
    }
    const body = el("div", "ln-editor-body");
    const textarea = el("textarea", "ln-textarea");
    textarea.value = note.content;
    textarea.placeholder = "Start writing… Markdown and - [ ] checklists supported.";
    textarea.setAttribute("aria-label", "Note content");
    textarea.hidden = editorMode !== "write";
    textarea.addEventListener("input", () => {
      const current = getOpenNote();
      if (!current)
        return;
      autoResizeTextarea(textarea);
      queueNotePatch(current.id, { content: textarea.value });
      const updated = getOpenNote();
      if (updated)
        refreshEditorMetrics(updated);
    });
    textarea.addEventListener("blur", () => {
      flushAutosave();
    });
    textarea.addEventListener("keydown", (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === "b") {
          e.preventDefault();
          runTextareaEdit("bold");
          return;
        }
        if (key === "i") {
          e.preventDefault();
          runTextareaEdit("italic");
          return;
        }
        if (key === "e") {
          e.preventDefault();
          runTextareaEdit("code");
          return;
        }
        if (key === "x" && e.shiftKey) {
          e.preventDefault();
          runTextareaEdit("strike");
          return;
        }
        if (key === "p" && e.shiftKey) {
          e.preventDefault();
          setEditorMode(editorMode === "write" ? "preview" : "write");
          return;
        }
        if (key === "s") {
          e.preventDefault();
          flushAutosave();
          return;
        }
      }
      if (e.key === "Enter" && !e.shiftKey && !mod) {
        const next = handleSmartEnter(textarea.value, textarea.selectionStart, textarea.selectionEnd);
        if (next) {
          e.preventDefault();
          textarea.value = next.value;
          textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
          autoResizeTextarea(textarea);
          const current = getOpenNote();
          if (current) {
            queueNotePatch(current.id, { content: next.value });
            const updated = getOpenNote();
            if (updated)
              refreshEditorMetrics(updated);
          }
          return;
        }
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const next = handleSmartTab(textarea.value, textarea.selectionStart, textarea.selectionEnd, e.shiftKey);
        textarea.value = next.value;
        textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
        autoResizeTextarea(textarea);
        const current = getOpenNote();
        if (current) {
          queueNotePatch(current.id, { content: next.value });
          const updated = getOpenNote();
          if (updated)
            refreshEditorMetrics(updated);
        }
      }
    });
    const previewHost = el("div", "ln-preview");
    previewHost.hidden = editorMode !== "preview";
    body.append(textarea, previewHost);
    const footer = el("div", "ln-editor-footer");
    const footerMetrics = el("div", "ln-footer-metrics");
    const footerUpdated = el("span");
    footer.append(footerMetrics, footerUpdated);
    shell.append(topbar, head, formatBar, body, footer);
    viewSlot.replaceChildren(shell);
    activeEditorRefs = {
      noteId: note.id,
      titleInput,
      textarea,
      previewHost,
      formatBar,
      savePill,
      saveText,
      pinBtn,
      chatBtn,
      writeModeBtn,
      previewModeBtn,
      tagsWrap,
      swatchRow,
      footerMetrics,
      footerUpdated
    };
    refreshEditorTags(note);
    refreshEditorSwatches(note);
    refreshEditorChatButton(note);
    refreshEditorMetrics(note);
    if (editorMode === "preview") {
      refreshEditorPreview(note);
    }
    requestAnimationFrame(() => {
      if (!activeEditorRefs || activeEditorRefs.noteId !== note.id)
        return;
      autoResizeTextarea(activeEditorRefs.textarea);
      if (pendingFocusTarget === "title") {
        pendingFocusTarget = null;
        activeEditorRefs.titleInput.focus();
        activeEditorRefs.titleInput.select();
      } else if (pendingFocusTarget === "body") {
        pendingFocusTarget = null;
        activeEditorRefs.textarea.focus();
      }
    });
  }
  function render() {
    renderBannerSlot();
    if (activeView === "editor" && getOpenNote()) {
      renderEditor();
    } else {
      activeView = "library";
      renderLibrary();
    }
  }
  const onRootKeydown = (e) => {
    const target = e.target;
    const inEditable = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
    if (activeView === "library" && e.key === "/" && !inEditable && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const input = root.querySelector(".ln-search-input");
      input?.focus();
    } else if (activeView === "editor" && (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "p") {
      e.preventDefault();
      setEditorMode(editorMode === "write" ? "preview" : "write");
    } else if (activeView === "editor" && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      flushAutosave();
    }
  };
  root.addEventListener("keydown", onRootKeydown);
  cleanups.push(() => root.removeEventListener("keydown", onRootKeydown));
  function applyBackendState(incoming, msg) {
    if (msg.requestId) {
      inflightRequests.delete(msg.requestId);
    }
    const normalized = normalizeNotebook(incoming);
    if (dirtyPatches.size > 0) {
      normalized.notes = normalized.notes.map((serverNote) => {
        const localPatch = dirtyPatches.get(serverNote.id);
        return localPatch ? applyNotePatch(serverNote, localPatch, serverNote.updatedAt) : serverNote;
      });
    }
    notebook = normalized;
    hydrated = true;
    if (inflightRequests.size === 0 && dirtyPatches.size === 0) {
      updateSaveIndicator("saved");
    }
    if (typeof msg.importedCount === "number" && msg.importedCount > 0) {
      showBanner({
        tone: "success",
        message: `Imported ${msg.importedCount} ${msg.importedCount === 1 ? "note" : "notes"}.`
      }, 3200);
    }
    if (msg.createdNoteId && msg.createdNoteId !== openNoteId) {
      openNoteId = msg.createdNoteId;
      activeView = "editor";
      editorMode = "write";
      render();
      return;
    }
    if (activeView === "editor" && activeEditorRefs && openNoteId === activeEditorRefs.noteId) {
      const openNoteNow = getOpenNote();
      if (!openNoteNow) {
        returnToLibrary();
        return;
      }
      root.dataset.font = notebook.preferences.font;
      root.dataset.accent = openNoteNow.accent;
      const titleFocused = document.activeElement === activeEditorRefs.titleInput;
      const bodyFocused = document.activeElement === activeEditorRefs.textarea;
      if (!titleFocused && !dirtyPatches.has(openNoteNow.id) && activeEditorRefs.titleInput.value !== openNoteNow.title) {
        activeEditorRefs.titleInput.value = openNoteNow.title;
      }
      if (!bodyFocused && !dirtyPatches.has(openNoteNow.id) && activeEditorRefs.textarea.value !== openNoteNow.content) {
        activeEditorRefs.textarea.value = openNoteNow.content;
        autoResizeTextarea(activeEditorRefs.textarea);
      }
      refreshEditorTags(openNoteNow);
      refreshEditorSwatches(openNoteNow);
      refreshEditorChatButton(openNoteNow);
      refreshEditorMetrics(openNoteNow);
      if (editorMode === "preview") {
        refreshEditorPreview(openNoteNow);
      }
      return;
    }
    render();
  }
  cleanups.push(ctx.onBackendMessage((raw) => {
    if (!raw || typeof raw !== "object")
      return;
    const msg = raw;
    if (msg.type === "state") {
      applyBackendState(msg.notebook, msg);
    } else if (msg.type === "command_action") {
      drawer.activate();
      if (msg.action === "new_note") {
        createNote();
      } else if (msg.action === "new_chat_note") {
        createNote({
          linkToActiveChat: true,
          chatId: msg.chatId ?? activeChat.chatId,
          characterId: msg.characterId ?? activeChat.characterId
        });
      } else if (msg.action === "focus_search") {
        activeView = "library";
        openNoteId = null;
        pendingFocusTarget = "search";
        render();
      }
    } else if (msg.type === "error") {
      if (msg.requestId)
        inflightRequests.delete(msg.requestId);
      updateSaveIndicator("error");
      showBanner({ tone: "error", message: msg.message }, 5000);
    }
  }));
  const syncActiveChat = () => {
    const next = safeActiveChat(ctx);
    if (next.chatId === activeChat.chatId && next.characterId === activeChat.characterId)
      return;
    activeChat = next;
    if (activeView === "editor") {
      const current = getOpenNote();
      if (current)
        refreshEditorChatButton(current);
    } else {
      render();
    }
  };
  cleanups.push(ctx.events.on("CHAT_CHANGED", syncActiveChat));
  cleanups.push(ctx.events.on("CHAT_SWITCHED", syncActiveChat));
  if (ctx.ui.events?.onDrawerChange) {
    cleanups.push(ctx.ui.events.onDrawerChange((state) => {
      if (!state.open) {
        flushAutosave();
      }
    }));
  }
  cleanups.push(drawer.onActivate(() => {
    syncActiveChat();
    if (activeView === "editor" && activeEditorRefs) {
      requestAnimationFrame(() => {
        if (activeEditorRefs)
          autoResizeTextarea(activeEditorRefs.textarea);
      });
    }
  }));
  cleanups.push(ctx.events.on("USER_LOGGED_OUT", () => {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    clearBannerTimer();
    dirtyPatches.clear();
    inflightRequests.clear();
    notebook = createEmptyNotebook();
    openNoteId = null;
    activeView = "library";
    activeEditorRefs = null;
  }));
  render();
  ctx.ready();
  post({ type: "init", requestId: createRequestId() });
  return () => {
    flushAutosave();
    clearBannerTimer();
    for (const dispose of cleanups) {
      try {
        dispose();
      } catch {}
    }
  };
}
export {
  setup
};
