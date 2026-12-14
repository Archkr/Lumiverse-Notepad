export interface MarkdownRenderOptions {
  onToggleCheckbox?: (lineIndex: number) => void;
  onCopyCode?: (code: string, button: HTMLButtonElement) => void;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function appendInlineMarkdown(parent: Node, text: string, doc: Document): void {
  // Tokenize inline markdown safely into DOM nodes (no innerHTML).
  const tokenRe =
    /(`[^`\n]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*\*([^*\n]+)\*\*\*)|(\*\*([^*\n]+)\*\*|__([^_\n]+)__)|(~~([^~\n]+)~~)|(\*([^*\n]+)\*|_([^_\n]+)_)/g;

  let cursor = 0;
  let match: RegExpExecArray | null;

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

export function renderMarkdownToFragment(
  source: string,
  doc: Document = document,
  options: MarkdownRenderOptions = {},
): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  const normalized = source.replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    const empty = doc.createElement("p");
    empty.className = "ln-md-empty";
    empty.textContent = "Nothing written yet. Switch to Write to start jotting down ideas.";
    fragment.appendChild(empty);
    return fragment;
  }

  const lines = normalized.split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Preserve extra intentional blank lines while skipping single block-separator blank lines
    if (!line.trim()) {
      let blankRun = 0;
      while (i < lines.length && !lines[i].trim()) {
        blankRun += 1;
        i += 1;
      }
      if (fragment.childNodes.length > 0 && i < lines.length && blankRun > 1) {
        for (let b = 1; b < blankRun; b += 1) {
          const spacer = doc.createElement("div");
          spacer.className = "ln-md-spacer";
          spacer.setAttribute("aria-hidden", "true");
          fragment.appendChild(spacer);
        }
      }
      continue;
    }

    // Fenced code block
    const fenceMatch = line.match(/^[ \t]*```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1]?.trim() ?? "";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^[ \t]*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;

      const codeText = codeLines.join("\n");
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
          void navigator.clipboard.writeText(codeText).then(() => {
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

    // Horizontal rule
    if (/^[ \t]*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      fragment.appendChild(doc.createElement("hr"));
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const heading = doc.createElement(`h${level}`);
      appendInlineMarkdown(heading, headingMatch[2], doc);
      fragment.appendChild(heading);
      i += 1;
      continue;
    }

    // Blockquote
    if (/^[ \t]*>/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^[ \t]*>/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^[ \t]*>\s?/, ""));
        i += 1;
      }
      const bq = doc.createElement("blockquote");
      bq.appendChild(renderMarkdownToFragment(quoteLines.join("\n"), doc, options));
      fragment.appendChild(bq);
      continue;
    }

    // Checklist / unordered list (require non-empty content after marker so stray "*" lines don't swallow items)
    if (/^[ \t]*[-*+]\s+\S/.test(line)) {
      const ul = doc.createElement("ul");
      let hasTask = false;
      while (i < lines.length && /^[ \t]*[-*+]\s+\S/.test(lines[i])) {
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
      if (hasTask) ul.classList.add("ln-md-task-list");
      fragment.appendChild(ul);
      continue;
    }

    // Ordered list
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

    // Paragraph (coalesce contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^[ \t]*```/.test(lines[i]) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^[ \t]*>/.test(lines[i]) &&
      !/^[ \t]*[-*+]\s+\S/.test(lines[i]) &&
      !/^[ \t]*\d+\.\s+/.test(lines[i]) &&
      !/^[ \t]*([-*_])(?:\s*\1){2,}\s*$/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    const p = doc.createElement("p");
    paraLines.forEach((pLine, idx) => {
      if (idx > 0) p.appendChild(doc.createElement("br"));
      appendInlineMarkdown(p, pLine, doc);
    });
    fragment.appendChild(p);
  }

  return fragment;
}
