import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import {
  applyFormatAction,
  handleSmartEnter,
  handleSmartTab,
  toggleCheckboxAtLine,
  type FormatAction,
} from "./editor-actions";
import { renderMarkdownToFragment } from "./markdown";
import {
  NOTE_TEMPLATES,
  applyNotePatch,
  buildNoteSnippet,
  collectAllTags,
  computeTextMetrics,
  countChecklistItems,
  createEmptyNotebook,
  createNoteId,
  createNoteRecord,
  deriveDisplayTitle,
  filterAndSortNotes,
  formatRelativeTime,
  normalizeNotebook,
  parseImportedFile,
  sanitizeTag,
  serializeNoteToMarkdown,
  slugifyFilename,
} from "./model";
import {
  NOTE_ACCENTS,
  type BackendToFrontend,
  type FrontendToBackend,
  type NoteAccent,
  type NoteDraftPatch,
  type NoteFont,
  type NoteRecord,
  type NoteScope,
  type NoteTemplateId,
  type NotebookData,
  type SortMode,
} from "./types";
import { ICONS, NOTEPAD_DRAWER_ICON, type IconName } from "./ui/icons";
import { NOTEPAD_CSS } from "./ui/styles";

const AUTOSAVE_DELAY_MS = 450;

const ACCENT_META: Record<NoteAccent, { label: string; color: string }> = {
  default: { label: "Theme", color: "var(--ln-primary)" },
  violet: { label: "Violet", color: "var(--ln-swatch-violet)" },
  amber: { label: "Amber", color: "var(--ln-swatch-amber)" },
  emerald: { label: "Sage", color: "var(--ln-swatch-emerald)" },
  rose: { label: "Rose", color: "var(--ln-swatch-rose)" },
  sky: { label: "Sky", color: "var(--ln-swatch-sky)" },
};

const FONT_LABELS: Record<NoteFont, string> = {
  sans: "Sans",
  serif: "Editorial Serif",
  mono: "Monospace",
};

const SORT_LABELS: Record<SortMode, string> = {
  updated: "Recently edited",
  created: "Date created",
  title: "Title (A–Z)",
};

const GUIDE_MARKDOWN = [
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
  "- `Tab` / `Shift + Tab` — Indent or outdent lines",
].join("\n");

type SaveState = "saved" | "dirty" | "saving" | "error";
type EditorMode = "write" | "preview";

interface BannerNotice {
  tone: "info" | "success" | "error";
  message: string;
  undoNoteId?: string;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name: IconName): HTMLSpanElement {
  const span = el("span", "ln-icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = ICONS[name];
  return span;
}

function iconBtn(
  iconName: IconName,
  label: string,
  onClick: (event: MouseEvent) => void,
  extraClass = "",
): HTMLButtonElement {
  const btn = el("button", `ln-icon-btn ${extraClass}`.trim());
  btn.type = "button";
  btn.title = label;
  btn.setAttribute("aria-label", label);
  btn.appendChild(icon(iconName));
  btn.addEventListener("click", onClick);
  return btn;
}

function createRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function safeActiveChat(ctx: SpindleFrontendContext): { chatId: string | null; characterId: string | null } {
  try {
    return ctx.getActiveChat();
  } catch {
    return { chatId: null, characterId: null };
  }
}

function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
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
  } catch {
    // Fallback ignored in headless environments
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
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

export function setup(ctx: SpindleFrontendContext): () => void {
  ctx.deferReady();

  const cleanups: Array<() => void> = [];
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
      markdown: GUIDE_MARKDOWN,
    },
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

  // ── Runtime State ──

  let notebook: NotebookData = createEmptyNotebook();
  let hydrated = false;
  let activeChat = safeActiveChat(ctx);
  let activeView: "library" | "editor" = "library";
  let openNoteId: string | null = null;
  let editorMode: EditorMode = "write";
  let scope: NoteScope = "all";
  let searchQuery = "";
  let accentFilter: NoteAccent | null = null;
  let tagFilter: string | null = null;
  let saveState: SaveState = "saved";
  let banner: BannerNotice | null = null;
  let bannerTimer: ReturnType<typeof setTimeout> | null = null;

  const dirtyPatches = new Map<string, NoteDraftPatch>();
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  const inflightRequests = new Set<string>();
  let pendingFocusTarget: "title" | "body" | "search" | null = null;
  let activeEditorRefs: {
    noteId: string;
    titleInput: HTMLInputElement;
    textarea: HTMLTextAreaElement;
    previewHost: HTMLDivElement;
    formatBar: HTMLDivElement;
    savePill: HTMLSpanElement;
    saveText: HTMLSpanElement;
    pinBtn: HTMLButtonElement;
    chatBtn: HTMLButtonElement;
    writeModeBtn: HTMLButtonElement;
    previewModeBtn: HTMLButtonElement;
    tagsWrap: HTMLDivElement;
    swatchRow: HTMLDivElement;
    footerMetrics: HTMLDivElement;
    footerUpdated: HTMLSpanElement;
  } | null = null;

  function post(payload: FrontendToBackend): void {
    ctx.sendToBackend(payload);
  }

  function clearBannerTimer(): void {
    if (bannerTimer) {
      clearTimeout(bannerTimer);
      bannerTimer = null;
    }
  }

  function showBanner(next: BannerNotice, durationMs = 4500): void {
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

  function getOpenNote(): NoteRecord | null {
    if (!openNoteId) return null;
    return notebook.notes.find((n) => n.id === openNoteId && n.trashedAt === null) ?? null;
  }

  function autoResizeTextarea(_ta: HTMLTextAreaElement): void {
    // Textarea flexes to fill 100% of the drawer height and scrolls smoothly inside.
  }

  function updateSaveIndicator(next: SaveState): void {
    saveState = next;
    if (!activeEditorRefs) return;
    activeEditorRefs.savePill.dataset.state = next;
    activeEditorRefs.saveText.textContent =
      next === "saving"
        ? "Saving…"
        : next === "dirty"
          ? "Editing…"
          : next === "error"
            ? "Save failed"
            : "Saved";
  }

  function flushAutosave(): void {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    if (dirtyPatches.size === 0) return;
    updateSaveIndicator("saving");
    for (const [noteId, patch] of dirtyPatches.entries()) {
      const requestId = createRequestId();
      inflightRequests.add(requestId);
      post({ type: "update_note", requestId, noteId, patch });
    }
    dirtyPatches.clear();
  }

  function queueNotePatch(noteId: string, patch: NoteDraftPatch, immediate = false): void {
    const idx = notebook.notes.findIndex((n) => n.id === noteId);
    if (idx === -1) return;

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
      if (autosaveTimer) clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(() => flushAutosave(), AUTOSAVE_DELAY_MS);
    }
  }

  function updatePreferences(patch: Partial<NotebookData["preferences"]>): void {
    notebook = {
      ...notebook,
      preferences: { ...notebook.preferences, ...patch },
    };
    root.dataset.font = notebook.preferences.font;
    post({ type: "update_preferences", patch });
  }

  function createNote(options?: {
    templateId?: NoteTemplateId;
    linkToActiveChat?: boolean;
    chatId?: string | null;
    characterId?: string | null;
  }): void {
    flushAutosave();
    const template =
      NOTE_TEMPLATES.find((t) => t.id === (options?.templateId ?? "blank")) ?? NOTE_TEMPLATES[0];
    const targetChatId = options?.linkToActiveChat
      ? (options.chatId ?? activeChat.chatId)
      : (options?.chatId ?? null);
    const targetCharId = options?.linkToActiveChat
      ? (options.characterId ?? activeChat.characterId)
      : (options?.characterId ?? null);

    const id = createNoteId(ctx.uuid ? () => ctx.uuid!.v4() : undefined);
    const draft = createNoteRecord({
      id,
      title: template.title,
      content: template.content,
      accent: template.accent,
      tags: [...template.tags],
      pinned: false,
      chatId: targetChatId,
      characterId: targetCharId,
    });

    // Optimistically insert & open immediately for 0ms latency
    notebook = {
      ...notebook,
      notes: [draft, ...notebook.notes],
      preferences: { ...notebook.preferences, lastActiveNoteId: id },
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
        characterId: draft.characterId,
      },
    });

    openNoteId = id;
    editorMode = "write";
    activeView = "editor";
    pendingFocusTarget = template.title ? "body" : "title";
    render();
  }

  function openNote(noteId: string, mode: EditorMode = "write"): void {
    flushAutosave();
    const note = notebook.notes.find((n) => n.id === noteId && n.trashedAt === null);
    if (!note) return;
    openNoteId = note.id;
    editorMode = mode;
    activeView = "editor";
    if (notebook.preferences.lastActiveNoteId !== note.id) {
      updatePreferences({ lastActiveNoteId: note.id });
    }
    render();
  }

  function returnToLibrary(): void {
    flushAutosave();
    activeView = "library";
    openNoteId = null;
    activeEditorRefs = null;
    root.dataset.accent = "default";
    render();
  }

  function trashNote(noteId: string): void {
    flushAutosave();
    const target = notebook.notes.find((n) => n.id === noteId);
    if (!target) return;

    const nextNotes = notebook.notes.map((n) =>
      n.id === noteId ? { ...n, pinned: false, trashedAt: Date.now() } : n,
    );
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
      undoNoteId: noteId,
    });
  }

  function restoreNote(noteId: string): void {
    const nextNotes = notebook.notes.map((n) =>
      n.id === noteId ? { ...n, trashedAt: null, updatedAt: Date.now() } : n,
    );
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

  async function deleteNoteForever(noteId: string): Promise<void> {
    const target = notebook.notes.find((n) => n.id === noteId);
    if (!target) return;
    const { confirmed } = await ctx.ui.showConfirm({
      title: "Delete Note Permanently",
      message: `Permanently delete “${deriveDisplayTitle(target)}”? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete Forever",
      cancelLabel: "Cancel",
    });
    if (!confirmed) return;

    notebook = { ...notebook, notes: notebook.notes.filter((n) => n.id !== noteId) };
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "delete_note_forever", requestId, noteId });
    if (scope === "trash" && !notebook.notes.some((n) => n.trashedAt !== null)) {
      scope = "all";
    }
    render();
  }

  async function emptyTrash(): Promise<void> {
    const count = notebook.notes.filter((n) => n.trashedAt !== null).length;
    if (count === 0) return;
    const { confirmed } = await ctx.ui.showConfirm({
      title: "Empty Trash",
      message: `Permanently delete ${count} trashed ${count === 1 ? "note" : "notes"}? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Empty Trash",
      cancelLabel: "Cancel",
    });
    if (!confirmed) return;

    notebook = { ...notebook, notes: notebook.notes.filter((n) => n.trashedAt === null) };
    scope = "all";
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "empty_trash", requestId });
    render();
    showBanner({ tone: "info", message: "Trash emptied." }, 2600);
  }

  function duplicateNote(noteId: string): void {
    flushAutosave();
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "duplicate_note", requestId, noteId });
  }

  function exportSingleNote(note: NoteRecord): void {
    const md = serializeNoteToMarkdown(note);
    const filename = `${slugifyFilename(deriveDisplayTitle(note))}.md`;
    triggerBrowserDownload(filename, md, "text/markdown;charset=utf-8");
    showBanner({ tone: "success", message: `Exported ${filename}` }, 2600);
  }

  function exportAllNotes(): void {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        version: 1,
        notes: notebook.notes.filter((n) => n.trashedAt === null),
      },
      null,
      2,
    );
    const datePart = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(
      `lumiverse-notepad-backup-${datePart}.json`,
      payload,
      "application/json;charset=utf-8",
    );
    showBanner({ tone: "success", message: "Exported notebook backup (.json)" }, 2800);
  }

  async function importNotesFromPicker(): Promise<void> {
    const decoder = new TextDecoder();
    const imported: Array<{
      title?: string;
      content?: string;
      accent?: NoteAccent;
      tags?: string[];
      pinned?: boolean;
    }> = [];

    try {
      if (ctx.uploads?.pickFile) {
        const files = await ctx.uploads.pickFile({
          accept: [".md", ".markdown", ".txt", ".json", "text/markdown", "text/plain", "application/json"],
          multiple: true,
          maxSizeBytes: 2 * 1024 * 1024,
        });
        for (const file of files) {
          const text = decoder.decode(file.bytes);
          imported.push(...parseImportedFile(file.name, text));
        }
      } else {
        const files = await new Promise<File[]>((resolve) => {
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

    if (imported.length === 0) return;
    const requestId = createRequestId();
    inflightRequests.add(requestId);
    post({ type: "import_notes", requestId, notes: imported });
  }

  // ── Persistent Shell Slots ──

  const bannerSlot = el("div", "ln-banner-slot");
  const viewSlot = el("div", "ln-view-slot");
  root.append(bannerSlot, viewSlot);

  function renderBannerSlot(): void {
    bannerSlot.replaceChildren();
    if (!banner) return;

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

  // ── Library Context Menus ──

  async function openLibraryMenu(event: MouseEvent): Promise<void> {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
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
        { key: "export_all", label: "Export All Backup (.json)", disabled: notebook.notes.filter((n) => n.trashedAt === null).length === 0 },
      ],
    });
    if (!selectedKey) return;
    if (selectedKey.startsWith("tpl:")) {
      const templateId = selectedKey.slice(4) as NoteTemplateId;
      createNote({ templateId, linkToActiveChat: scope === "chat" && Boolean(activeChat.chatId) });
    } else if (selectedKey.startsWith("sort:")) {
      const sortBy = selectedKey.slice(5) as SortMode;
      updatePreferences({ sortBy });
      render();
    } else if (selectedKey === "import") {
      void importNotesFromPicker();
    } else if (selectedKey === "export_all") {
      exportAllNotes();
    }
  }

  async function openNoteCardMenu(note: NoteRecord, x: number, y: number): Promise<void> {
    const isTrashed = note.trashedAt !== null;
    const isLinkedHere = Boolean(activeChat.chatId && note.chatId === activeChat.chatId);

    const items = isTrashed
      ? [
          { key: "restore", label: "Restore Note" },
          { key: "div1", label: "", type: "divider" as const },
          { key: "delete_forever", label: "Delete Forever", danger: true },
        ]
      : [
          { key: "open", label: "Open" },
          { key: "preview", label: "Open in Preview" },
          { key: "pin", label: note.pinned ? "Unpin Note" : "Pin Note" },
          ...(activeChat.chatId
            ? [{ key: "toggle_chat", label: isLinkedHere ? "Unlink from This Chat" : "Link to This Chat" }]
            : note.chatId
              ? [{ key: "unlink_chat", label: "Unlink from Chat" }]
              : []),
          { key: "div1", label: "", type: "divider" as const },
          { key: "copy", label: "Copy Markdown" },
          { key: "export", label: "Export .md" },
          { key: "duplicate", label: "Duplicate" },
          { key: "div2", label: "", type: "divider" as const },
          { key: "trash", label: "Move to Trash", danger: true },
        ];

    const { selectedKey } = await ctx.ui.showContextMenu({
      position: { x, y },
      items,
    });
    if (!selectedKey) return;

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
        queueNotePatch(
          note.id,
          isLinkedHere
            ? { chatId: null, characterId: null }
            : { chatId: activeChat.chatId, characterId: activeChat.characterId },
          true,
        );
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
          message: ok ? "Copied note to clipboard." : "Could not copy to clipboard.",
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
        void deleteNoteForever(note.id);
        break;
    }
  }

  async function openEditorMenu(event: MouseEvent): Promise<void> {
    const note = getOpenNote();
    if (!note) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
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
          label: notebook.preferences.showFormattingBar ? "Hide Formatting Bar" : "Show Formatting Bar",
        },
        { key: "div2", label: "", type: "divider" },
        { key: "trash", label: "Move to Trash", danger: true },
      ],
    });
    if (!selectedKey) return;

    if (selectedKey === "copy") {
      const ok = await copyTextToClipboard(serializeNoteToMarkdown(note));
      showBanner({
        tone: ok ? "success" : "error",
        message: ok ? "Copied note to clipboard." : "Could not copy to clipboard.",
      }, 2400);
    } else if (selectedKey === "export") {
      exportSingleNote(note);
    } else if (selectedKey === "duplicate") {
      duplicateNote(note.id);
    } else if (selectedKey.startsWith("font:")) {
      const font = selectedKey.slice(5) as NoteFont;
      updatePreferences({ font });
      if (activeEditorRefs) autoResizeTextarea(activeEditorRefs.textarea);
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

  // ── Render: Library View ──

  function renderNoteCard(note: NoteRecord): HTMLElement {
    const isTrashed = note.trashedAt !== null;
    const card = el("div", `ln-card${note.pinned ? " is-pinned" : ""}`);
    card.dataset.accent = note.accent;
    card.dataset.noteId = note.id;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", deriveDisplayTitle(note));

    const openCard = () => {
      if (!isTrashed) openNote(note.id, "write");
    };
    card.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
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
      void openNoteCardMenu(note, e.clientX, e.clientY);
    });

    const top = el("div", "ln-card-top");
    const title = el("h3", "ln-card-title", deriveDisplayTitle(note));
    const actions = el("div", "ln-card-actions");

    if (isTrashed) {
      actions.append(
        iconBtn("restore", "Restore note", (e) => {
          e.stopPropagation();
          restoreNote(note.id);
        }),
        iconBtn(
          "trash",
          "Delete permanently",
          (e) => {
            e.stopPropagation();
            void deleteNoteForever(note.id);
          },
          "is-danger",
        ),
      );
    } else {
      const pinButton = iconBtn(
        note.pinned ? "pinFilled" : "pin",
        note.pinned ? "Unpin note" : "Pin note",
        (e) => {
          e.stopPropagation();
          queueNotePatch(note.id, { pinned: !note.pinned }, true);
          render();
        },
        note.pinned ? "is-active" : "",
      );
      const moreButton = iconBtn("more", "Note actions", (e) => {
        e.stopPropagation();
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        void openNoteCardMenu(note, rect.left, rect.bottom + 4);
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
      taskBadge.append(
        icon("checklist"),
        document.createTextNode(`${checklist.completed}/${checklist.total}`),
      );
      badges.appendChild(taskBadge);
    }

    for (const tag of note.tags.slice(0, 3)) {
      badges.appendChild(el("span", "ln-badge", `#${tag}`));
    }
    if (note.tags.length > 3) {
      badges.appendChild(el("span", "ln-badge", `+${note.tags.length - 3}`));
    }

    const time = el(
      "span",
      "ln-card-time",
      formatRelativeTime(isTrashed ? (note.trashedAt ?? note.updatedAt) : note.updatedAt),
    );

    meta.append(badges, time);
    card.append(top, snippet, meta);
    return card;
  }

  function renderLibrary(): void {
    activeEditorRefs = null;
    root.dataset.accent = "default";
    root.dataset.font = notebook.preferences.font;

    const liveNotes = notebook.notes.filter((n) => n.trashedAt === null);
    const trashedNotes = notebook.notes.filter((n) => n.trashedAt !== null);
    const chatNotes = activeChat.chatId
      ? liveNotes.filter((n) => n.chatId === activeChat.chatId)
      : [];
    const pinnedNotes = liveNotes.filter((n) => n.pinned);

    if (scope === "trash" && trashedNotes.length === 0) {
      scope = "all";
    }

    const lib = el("div", "ln-library");

    // Header
    const header = el("div", "ln-lib-header");
    const brand = el("div", "ln-brand");
    const mark = el("div", "ln-brand-mark");
    mark.innerHTML = NOTEPAD_DRAWER_ICON;

    const brandText = el("div", "ln-brand-text");
    const titleRow = el("div", "ln-brand-title-row");
    titleRow.append(
      el("h2", "ln-brand-title", "Notepad"),
      el("span", "ln-count-pill", String(liveNotes.length)),
    );
    const subCopy = activeChat.chatId
      ? `${chatNotes.length} linked to this chat`
      : hydrated
        ? SORT_LABELS[notebook.preferences.sortBy]
        : "Syncing notebook…";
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
      void openLibraryMenu(e);
    });

    headerActions.append(newBtn, menuBtn);
    header.append(brand, headerActions);
    lib.appendChild(header);

    // Search bar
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

    const clearBtn = iconBtn(
      "close",
      "Clear search",
      () => {
        searchQuery = "";
        searchInput.value = "";
        clearBtn.hidden = true;
        kbdHint.hidden = false;
        searchInput.focus();
        renderLibraryListOnly(listHost);
      },
      "ln-search-clear",
    );
    clearBtn.hidden = searchQuery.length === 0;

    const kbdHint = el("span", "ln-search-kbd", "/");
    kbdHint.hidden = searchQuery.length > 0;

    searchWrap.append(searchIcon, searchInput, clearBtn, kbdHint);
    lib.appendChild(searchWrap);

    // Scope Pills
    const scopeBar = el("div", "ln-scope-bar");
    const scopes = el("div", "ln-scopes");
    scopes.setAttribute("role", "tablist");

    const addScopePill = (
      id: NoteScope,
      label: string,
      count: number,
      showLiveDot = false,
    ) => {
      const btn = el("button", `ln-scope-pill${scope === id ? " is-active" : ""}`);
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(scope === id));
      if (showLiveDot) btn.appendChild(el("span", "ln-live-dot"));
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

    // Accent Dots + Tags Filter Row (only shown when there are notes)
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
        dot.title =
          accentFilter === accent
            ? `Clear ${ACCENT_META[accent].label} filter`
            : `Filter: ${ACCENT_META[accent].label}`;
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
          const pill = el(
            "button",
            `ln-tag-filter${tagFilter === entry.tag ? " is-active" : ""}`,
            `#${entry.tag}`,
          );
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

    // Trash bar when viewing trash
    if (scope === "trash" && trashedNotes.length > 0) {
      const trashBar = el("div", "ln-trash-bar");
      trashBar.appendChild(
        el(
          "span",
          undefined,
          `${trashedNotes.length} ${trashedNotes.length === 1 ? "note" : "notes"} in Trash`,
        ),
      );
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

  function renderLibraryListOnly(listHost: HTMLElement): void {
    listHost.replaceChildren();
    const visible = filterAndSortNotes(notebook.notes, {
      scope,
      activeChatId: activeChat.chatId,
      query: searchQuery,
      accentFilter: scope === "trash" ? null : accentFilter,
      tagFilter: scope === "trash" ? null : tagFilter,
      sortBy: notebook.preferences.sortBy,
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
        for (const note of pinned) listHost.appendChild(renderNoteCard(note));
      }

      if (unpinned.length > 0) {
        if (pinned.length > 0) {
          listHost.appendChild(el("div", "ln-group-label", "Recent"));
        }
        for (const note of unpinned) listHost.appendChild(renderNoteCard(note));
      }
      return;
    }

    for (const note of visible) {
      listHost.appendChild(renderNoteCard(note));
    }
  }

  function renderEmptyState(): HTMLElement {
    const hasFilters = Boolean(searchQuery.trim() || accentFilter || tagFilter);
    const liveCount = notebook.notes.filter((n) => n.trashedAt === null).length;

    const box = el("div", "ln-empty");
    const glyph = el("div", "ln-empty-glyph");
    glyph.innerHTML = scope === "chat" ? ICONS.chat : hasFilters ? ICONS.search : NOTEPAD_DRAWER_ICON;

    if (hasFilters) {
      box.append(
        glyph,
        el("h3", "ln-empty-title", "No matching notes"),
        el("p", "ln-empty-copy", "Try a different search term or clear your active color/tag filters."),
      );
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
      box.append(
        glyph,
        el("h3", "ln-empty-title", "No notes for this chat yet"),
        el(
          "p",
          "ln-empty-copy",
          "Keep plot details, character reminders, or checklists linked directly to this conversation.",
        ),
      );
      const chatNoteBtn = el("button", "ln-btn ln-btn-primary");
      chatNoteBtn.type = "button";
      chatNoteBtn.append(icon("plus"), el("span", undefined, "New note for this chat"));
      chatNoteBtn.addEventListener("click", () => createNote({ linkToActiveChat: true }));
      box.appendChild(chatNoteBtn);
      return box;
    }

    if (scope === "pinned") {
      box.append(
        glyph,
        el("h3", "ln-empty-title", "No pinned notes"),
        el("p", "ln-empty-copy", "Pin important notes to keep them anchored at the top of your library."),
      );
      return box;
    }

    if (liveCount === 0) {
      box.append(
        glyph,
        el("h3", "ln-empty-title", "Your quiet side-drawer notepad"),
        el(
          "p",
          "ln-empty-copy",
          "Jot down ideas, track story threads, or build interactive checklists — synced automatically to your account.",
        ),
      );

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

  // ── Render: Focused Editor View ──

  function refreshEditorMetrics(note: NoteRecord): void {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id) return;
    const metrics = computeTextMetrics(note.content);
    const checklist = countChecklistItems(note.content);

    const parts: string[] = [
      `${metrics.words} ${metrics.words === 1 ? "word" : "words"}`,
      `${metrics.characters} chars`,
    ];
    if (checklist.total > 0) {
      parts.push(`✓ ${checklist.completed}/${checklist.total}`);
    } else if (metrics.readingMinutes > 0) {
      parts.push(`${metrics.readingMinutes} min read`);
    }

    activeEditorRefs.footerMetrics.replaceChildren();
    parts.forEach((part, idx) => {
      if (idx > 0) activeEditorRefs!.footerMetrics.appendChild(el("span", "ln-footer-sep", "·"));
      activeEditorRefs!.footerMetrics.appendChild(el("span", undefined, part));
    });
    activeEditorRefs.footerUpdated.textContent = formatRelativeTime(note.updatedAt);
  }

  function refreshEditorPreview(note: NoteRecord): void {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id) return;
    const fragment = renderMarkdownToFragment(note.content, document, {
      onToggleCheckbox: (lineIndex) => {
        const latest = getOpenNote();
        if (!latest) return;
        const nextContent = toggleCheckboxAtLine(latest.content, lineIndex);
        if (nextContent === latest.content) return;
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
        void copyTextToClipboard(code).then((ok) => {
          button.textContent = ok ? "Copied" : "Error";
          setTimeout(() => {
            button.textContent = "Copy";
          }, 1400);
        });
      },
    });
    activeEditorRefs.previewHost.replaceChildren(fragment);
  }

  function refreshEditorTags(note: NoteRecord): void {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id) return;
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
        if (!current) return;
        const nextTags = current.tags.filter((t) => t !== tag);
        queueNotePatch(current.id, { tags: nextTags }, true);
        const updated = getOpenNote();
        if (updated) refreshEditorTags(updated);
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
        if (!cleaned) return;
        const current = getOpenNote();
        if (!current || current.tags.includes(cleaned)) return;
        queueNotePatch(current.id, { tags: [...current.tags, cleaned] }, true);
        const updated = getOpenNote();
        if (updated) refreshEditorTags(updated);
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

  function refreshEditorSwatches(note: NoteRecord): void {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id) return;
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
        if (!current) return;
        root.dataset.accent = accent;
        queueNotePatch(current.id, { accent }, true);
        const updated = getOpenNote();
        if (updated) refreshEditorSwatches(updated);
      });
      row.appendChild(dot);
    }
  }

  function refreshEditorChatButton(note: NoteRecord): void {
    if (!activeEditorRefs || activeEditorRefs.noteId !== note.id) return;
    const btn = activeEditorRefs.chatBtn;
    const isLinkedHere = Boolean(activeChat.chatId && note.chatId === activeChat.chatId);
    const isLinkedOther = Boolean(note.chatId && note.chatId !== activeChat.chatId);
    btn.classList.toggle("is-active", isLinkedHere || isLinkedOther);
    btn.hidden = !activeChat.chatId && !note.chatId;
    btn.title = isLinkedHere
      ? "Linked to this chat (click to unlink)"
      : isLinkedOther
        ? activeChat.chatId
          ? "Linked to another chat (click to link to this chat)"
          : "Linked to a chat (click to unlink)"
        : "Link note to current chat";
    btn.setAttribute("aria-label", btn.title);
  }

  function setEditorMode(mode: EditorMode): void {
    editorMode = mode;
    const note = getOpenNote();
    if (!activeEditorRefs || !note) return;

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
        if (!activeEditorRefs) return;
        autoResizeTextarea(activeEditorRefs.textarea);
        activeEditorRefs.textarea.focus();
      });
    }
  }

  function runTextareaEdit(action: FormatAction): void {
    const note = getOpenNote();
    if (!activeEditorRefs || !note) return;
    const ta = activeEditorRefs.textarea;
    const result = applyFormatAction(ta.value, ta.selectionStart, ta.selectionEnd, action);
    ta.value = result.value;
    ta.focus();
    ta.setSelectionRange(result.selectionStart, result.selectionEnd);
    autoResizeTextarea(ta);
    queueNotePatch(note.id, { content: result.value });
    const updated = getOpenNote();
    if (updated) refreshEditorMetrics(updated);
  }

  function renderEditor(): void {
    const note = getOpenNote();
    if (!note) {
      returnToLibrary();
      return;
    }

    root.dataset.accent = note.accent;
    root.dataset.font = notebook.preferences.font;

    const shell = el("div", "ln-editor");

    // Topbar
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
    const saveText = el(
      "span",
      "ln-save-text",
      saveState === "saving" ? "Saving…" : saveState === "dirty" ? "Editing…" : "Saved",
    );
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

    const pinBtn = iconBtn(
      note.pinned ? "pinFilled" : "pin",
      note.pinned ? "Unpin note" : "Pin note",
      () => {
        const current = getOpenNote();
        if (!current) return;
        const nextPinned = !current.pinned;
        queueNotePatch(current.id, { pinned: nextPinned }, true);
        pinBtn.classList.toggle("is-active", nextPinned);
        pinBtn.replaceChildren(icon(nextPinned ? "pinFilled" : "pin"));
        pinBtn.title = nextPinned ? "Unpin note" : "Pin note";
      },
      note.pinned ? "is-active" : "",
    );

    const chatBtn = iconBtn("chat", "Link note to current chat", () => {
      const current = getOpenNote();
      if (!current) return;
      const isLinkedHere = Boolean(activeChat.chatId && current.chatId === activeChat.chatId);
      if (isLinkedHere || (!activeChat.chatId && current.chatId)) {
        queueNotePatch(current.id, { chatId: null, characterId: null }, true);
        showBanner({ tone: "info", message: "Unlinked note from chat." }, 2200);
      } else if (activeChat.chatId) {
        queueNotePatch(
          current.id,
          { chatId: activeChat.chatId, characterId: activeChat.characterId },
          true,
        );
        showBanner({ tone: "success", message: "Linked note to current chat." }, 2200);
      }
      const updated = getOpenNote();
      if (updated) refreshEditorChatButton(updated);
    });

    const moreBtn = iconBtn("more", "More note options", (e) => void openEditorMenu(e));

    topRight.append(modeSwitch, pinBtn, chatBtn, moreBtn);
    topbar.append(topLeft, topRight);

    // Title & Meta Ribbon
    const head = el("div", "ln-editor-head");
    const titleInput = el("input", "ln-title-input");
    titleInput.type = "text";
    titleInput.value = note.title;
    titleInput.placeholder = "Untitled note";
    titleInput.setAttribute("aria-label", "Note title");
    titleInput.addEventListener("input", () => {
      const current = getOpenNote();
      if (!current) return;
      queueNotePatch(current.id, { title: titleInput.value });
    });
    titleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (editorMode !== "write") setEditorMode("write");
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

    // Formatting Toolbar
    const formatBar = el("div", "ln-format-bar");
    formatBar.hidden = editorMode !== "write" || !notebook.preferences.showFormattingBar;

    const formatItems: Array<
      | { sep: true }
      | { action: FormatAction; icon: IconName; label: string }
    > = [
      { action: "bold", icon: "bold", label: "Bold (Ctrl/Cmd+B)" },
      { action: "italic", icon: "italic", label: "Italic (Ctrl/Cmd+I)" },
      { action: "strike", icon: "strike", label: "Strikethrough (Ctrl/Cmd+Shift+X)" },
      { action: "code", icon: "code", label: "Inline code (Ctrl/Cmd+E)" },
      { sep: true },
      { action: "heading", icon: "heading", label: "Heading" },
      { action: "bullet", icon: "bullet", label: "Bullet list" },
      { action: "checklist", icon: "checklist", label: "Checklist item" },
      { action: "quote", icon: "quote", label: "Blockquote" },
      { action: "divider", icon: "divider", label: "Horizontal divider" },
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

    // Body: Textarea + Preview
    const body = el("div", "ln-editor-body");

    const textarea = el("textarea", "ln-textarea");
    textarea.value = note.content;
    textarea.placeholder = "Start writing… Markdown and - [ ] checklists supported.";
    textarea.setAttribute("aria-label", "Note content");
    textarea.hidden = editorMode !== "write";

    textarea.addEventListener("input", () => {
      const current = getOpenNote();
      if (!current) return;
      autoResizeTextarea(textarea);
      queueNotePatch(current.id, { content: textarea.value });
      const updated = getOpenNote();
      if (updated) refreshEditorMetrics(updated);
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
            if (updated) refreshEditorMetrics(updated);
          }
          return;
        }
      }

      if (e.key === "Tab") {
        e.preventDefault();
        const next = handleSmartTab(
          textarea.value,
          textarea.selectionStart,
          textarea.selectionEnd,
          e.shiftKey,
        );
        textarea.value = next.value;
        textarea.setSelectionRange(next.selectionStart, next.selectionEnd);
        autoResizeTextarea(textarea);
        const current = getOpenNote();
        if (current) {
          queueNotePatch(current.id, { content: next.value });
          const updated = getOpenNote();
          if (updated) refreshEditorMetrics(updated);
        }
      }
    });

    const previewHost = el("div", "ln-preview");
    previewHost.hidden = editorMode !== "preview";

    body.append(textarea, previewHost);

    // Footer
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
      footerUpdated,
    };

    refreshEditorTags(note);
    refreshEditorSwatches(note);
    refreshEditorChatButton(note);
    refreshEditorMetrics(note);
    if (editorMode === "preview") {
      refreshEditorPreview(note);
    }

    requestAnimationFrame(() => {
      if (!activeEditorRefs || activeEditorRefs.noteId !== note.id) return;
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

  function render(): void {
    renderBannerSlot();
    if (activeView === "editor" && getOpenNote()) {
      renderEditor();
    } else {
      activeView = "library";
      renderLibrary();
    }
  }

  // ── Keyboard Shortcuts (Drawer-Scoped) ──

  const onRootKeydown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const inEditable =
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable);

    if (activeView === "library" && e.key === "/" && !inEditable && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const input = root.querySelector<HTMLInputElement>(".ln-search-input");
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

  // ── Backend Reconciliation ──

  function applyBackendState(incoming: NotebookData, msg: Extract<BackendToFrontend, { type: "state" }>): void {
    if (msg.requestId) {
      inflightRequests.delete(msg.requestId);
    }

    const normalized = normalizeNotebook(incoming);

    // Preserve any locally buffered edits for notes with unsent dirty patches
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
        message: `Imported ${msg.importedCount} ${msg.importedCount === 1 ? "note" : "notes"}.`,
      }, 3200);
    }

    if (msg.createdNoteId && msg.createdNoteId !== openNoteId) {
      openNoteId = msg.createdNoteId;
      activeView = "editor";
      editorMode = "write";
      render();
      return;
    }

    // If the user is actively typing in the editor, avoid tearing down the DOM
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

  cleanups.push(
    ctx.onBackendMessage((raw) => {
      if (!raw || typeof raw !== "object") return;
      const msg = raw as BackendToFrontend;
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
            characterId: msg.characterId ?? activeChat.characterId,
          });
        } else if (msg.action === "focus_search") {
          activeView = "library";
          openNoteId = null;
          pendingFocusTarget = "search";
          render();
        }
      } else if (msg.type === "error") {
        if (msg.requestId) inflightRequests.delete(msg.requestId);
        updateSaveIndicator("error");
        showBanner({ tone: "error", message: msg.message }, 5000);
      }
    }),
  );

  // ── Host Lifecycle & Chat Tracking ──

  const syncActiveChat = () => {
    const next = safeActiveChat(ctx);
    if (next.chatId === activeChat.chatId && next.characterId === activeChat.characterId) return;
    activeChat = next;
    if (activeView === "editor") {
      const current = getOpenNote();
      if (current) refreshEditorChatButton(current);
    } else {
      render();
    }
  };

  cleanups.push(ctx.events.on("CHAT_CHANGED", syncActiveChat));
  cleanups.push(ctx.events.on("CHAT_SWITCHED", syncActiveChat));

  if (ctx.ui.events?.onDrawerChange) {
    cleanups.push(
      ctx.ui.events.onDrawerChange((state) => {
        if (!state.open) {
          flushAutosave();
        }
      }),
    );
  }

  cleanups.push(
    drawer.onActivate(() => {
      syncActiveChat();
      if (activeView === "editor" && activeEditorRefs) {
        requestAnimationFrame(() => {
          if (activeEditorRefs) autoResizeTextarea(activeEditorRefs.textarea);
        });
      }
    }),
  );

  cleanups.push(
    ctx.events.on("USER_LOGGED_OUT", () => {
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
    }),
  );

  render();
  ctx.ready();
  post({ type: "init", requestId: createRequestId() });

  return () => {
    flushAutosave();
    clearBannerTimer();
    for (const dispose of cleanups) {
      try {
        dispose();
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}
