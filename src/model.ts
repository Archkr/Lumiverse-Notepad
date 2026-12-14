import {
  NOTE_ACCENTS,
  NOTE_FONTS,
  SORT_MODES,
  type NoteAccent,
  type NoteDraftPatch,
  type NoteFont,
  type NoteRecord,
  type NoteScope,
  type NoteTemplateId,
  type NotebookData,
  type NotebookPreferences,
  type SortMode,
} from "./types";

export const MAX_NOTES = 500;
export const MAX_NOTE_TITLE_LENGTH = 160;
export const MAX_NOTE_CONTENT_LENGTH = 250_000;
export const MAX_TAGS_PER_NOTE = 12;
export const MAX_TAG_LENGTH = 32;

export const DEFAULT_PREFERENCES: NotebookPreferences = {
  font: "sans",
  sortBy: "updated",
  showFormattingBar: true,
  lastActiveNoteId: null,
};

export const NOTE_TEMPLATES: ReadonlyArray<{
  id: NoteTemplateId;
  label: string;
  subtitle: string;
  title: string;
  content: string;
  accent: NoteAccent;
  tags: string[];
}> = [
  {
    id: "blank",
    label: "Blank note",
    subtitle: "Clean sheet, ready to write",
    title: "",
    content: "",
    accent: "default",
    tags: [],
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
      "> ",
    ].join("\n"),
    accent: "violet",
    tags: ["session"],
  },
  {
    id: "checklist",
    label: "Quick checklist",
    subtitle: "Interactive tasks you can check off",
    title: "Checklist",
    content: [
      "- [ ] First item",
      "- [ ] Second item",
      "- [ ] Third item",
    ].join("\n"),
    accent: "emerald",
    tags: ["tasks"],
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
      "- ",
    ].join("\n"),
    accent: "amber",
    tags: ["outline"],
  },
];

let fallbackIdCounter = 0;

export function createNoteId(uuid?: () => string): string {
  if (uuid) {
    try {
      const value = uuid();
      if (typeof value === "string" && value.trim()) return value.trim();
    } catch {
      // Fall back to local generator below.
    }
  }
  fallbackIdCounter = (fallbackIdCounter + 1) % 1_000_000;
  return `note_${Date.now().toString(36)}_${fallbackIdCounter.toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isNoteAccent(value: unknown): value is NoteAccent {
  return typeof value === "string" && (NOTE_ACCENTS as readonly string[]).includes(value);
}

export function isNoteFont(value: unknown): value is NoteFont {
  return typeof value === "string" && (NOTE_FONTS as readonly string[]).includes(value);
}

export function isSortMode(value: unknown): value is SortMode {
  return typeof value === "string" && (SORT_MODES as readonly string[]).includes(value);
}

export function sanitizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .toLowerCase()
    .slice(0, MAX_TAG_LENGTH);
}

export function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const tag = sanitizeTag(item);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= MAX_TAGS_PER_NOTE) break;
  }
  return result;
}

export function normalizeTitle(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\r\n]+/g, " ").slice(0, MAX_NOTE_TITLE_LENGTH);
}

export function normalizeContent(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\r\n/g, "\n").slice(0, MAX_NOTE_CONTENT_LENGTH);
}

export function normalizeNote(raw: unknown, now = Date.now()): NoteRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" && obj.id.trim().length > 0 ? obj.id.trim() : createNoteId();
  const createdAt =
    typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt) ? obj.createdAt : now;
  const updatedAt =
    typeof obj.updatedAt === "number" && Number.isFinite(obj.updatedAt) ? obj.updatedAt : createdAt;
  const trashedAt =
    typeof obj.trashedAt === "number" && Number.isFinite(obj.trashedAt) ? obj.trashedAt : null;

  return {
    id,
    title: normalizeTitle(obj.title),
    content: normalizeContent(obj.content),
    accent: isNoteAccent(obj.accent) ? obj.accent : "default",
    tags: normalizeTags(obj.tags),
    pinned: Boolean(obj.pinned),
    chatId: typeof obj.chatId === "string" && obj.chatId.trim() ? obj.chatId.trim() : null,
    characterId:
      typeof obj.characterId === "string" && obj.characterId.trim()
        ? obj.characterId.trim()
        : null,
    createdAt,
    updatedAt,
    trashedAt,
  };
}

export function normalizePreferences(raw: unknown): NotebookPreferences {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    font: isNoteFont(obj.font) ? obj.font : DEFAULT_PREFERENCES.font,
    sortBy: isSortMode(obj.sortBy) ? obj.sortBy : DEFAULT_PREFERENCES.sortBy,
    showFormattingBar:
      typeof obj.showFormattingBar === "boolean"
        ? obj.showFormattingBar
        : DEFAULT_PREFERENCES.showFormattingBar,
    lastActiveNoteId:
      typeof obj.lastActiveNoteId === "string" && obj.lastActiveNoteId.trim()
        ? obj.lastActiveNoteId.trim()
        : null,
  };
}

export function createEmptyNotebook(): NotebookData {
  return {
    version: 1,
    revision: 0,
    notes: [],
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export function normalizeNotebook(raw: unknown): NotebookData {
  if (!raw || typeof raw !== "object") return createEmptyNotebook();
  const obj = raw as Record<string, unknown>;
  const seenIds = new Set<string>();
  const notes: NoteRecord[] = [];
  if (Array.isArray(obj.notes)) {
    for (const entry of obj.notes) {
      const normalized = normalizeNote(entry);
      if (!normalized || seenIds.has(normalized.id)) continue;
      seenIds.add(normalized.id);
      notes.push(normalized);
      if (notes.length >= MAX_NOTES) break;
    }
  }
  const preferences = normalizePreferences(obj.preferences);
  if (
    preferences.lastActiveNoteId &&
    !notes.some((n) => n.id === preferences.lastActiveNoteId && n.trashedAt === null)
  ) {
    preferences.lastActiveNoteId = null;
  }
  const revision =
    typeof obj.revision === "number" && Number.isInteger(obj.revision) && obj.revision >= 0
      ? obj.revision
      : 0;

  return {
    version: 1,
    revision,
    notes,
    preferences,
  };
}

export function createNoteRecord(
  input: {
    id?: string;
    title?: string;
    content?: string;
    accent?: NoteAccent;
    tags?: string[];
    pinned?: boolean;
    chatId?: string | null;
    characterId?: string | null;
  },
  now = Date.now(),
): NoteRecord {
  return {
    id: input.id && input.id.trim() ? input.id.trim() : createNoteId(),
    title: normalizeTitle(input.title),
    content: normalizeContent(input.content),
    accent: isNoteAccent(input.accent) ? input.accent : "default",
    tags: normalizeTags(input.tags),
    pinned: Boolean(input.pinned),
    chatId: typeof input.chatId === "string" && input.chatId.trim() ? input.chatId.trim() : null,
    characterId:
      typeof input.characterId === "string" && input.characterId.trim()
        ? input.characterId.trim()
        : null,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
  };
}

export function applyNotePatch(
  note: NoteRecord,
  patch: NoteDraftPatch,
  now = Date.now(),
): NoteRecord {
  const next: NoteRecord = { ...note };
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
    next.chatId =
      typeof patch.chatId === "string" && patch.chatId.trim() ? patch.chatId.trim() : null;
  }
  if (patch.characterId !== undefined) {
    next.characterId =
      typeof patch.characterId === "string" && patch.characterId.trim()
        ? patch.characterId.trim()
        : null;
  }
  if (patch.trashedAt !== undefined) {
    next.trashedAt =
      typeof patch.trashedAt === "number" && Number.isFinite(patch.trashedAt)
        ? patch.trashedAt
        : null;
  }

  if (contentChanged) {
    next.updatedAt = now;
  }
  return next;
}

export function deriveDisplayTitle(note: Pick<NoteRecord, "title" | "content">): string {
  const explicit = note.title.trim();
  if (explicit) return explicit;
  const firstLine = note.content
    .split("\n")
    .map((line) => stripMarkdownInline(line).trim())
    .find((line) => line.length > 0);
  if (firstLine) {
    return firstLine.length > 64 ? `${firstLine.slice(0, 61).trimEnd()}…` : firstLine;
  }
  return "Untitled note";
}

export function stripMarkdownInline(text: string): string {
  return text
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s?/, "")
    .replace(/^[-*+]\s+\[[ xX]\]\s+/, "")
    .replace(/^[-*+]\s+/, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1");
}

export function buildNoteSnippet(note: Pick<NoteRecord, "title" | "content">, maxLength = 135): string {
  const lines = note.content.split("\n");
  const skipFirstContentLine = !note.title.trim();
  let skippedFirst = false;
  const parts: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^```/.test(trimmed) || /^[-*_]{3,}$/.test(trimmed)) continue;
    const cleaned = stripMarkdownInline(trimmed).trim();
    if (!cleaned) continue;
    if (skipFirstContentLine && !skippedFirst) {
      skippedFirst = true;
      continue;
    }
    parts.push(cleaned);
    if (parts.join(" · ").length >= maxLength + 20) break;
  }

  const joined = parts.join(" · ");
  if (!joined) return "No additional text";
  return joined.length > maxLength ? `${joined.slice(0, maxLength - 1).trimEnd()}…` : joined;
}

export interface ChecklistSummary {
  total: number;
  completed: number;
}

const CHECKBOX_LINE_RE = /^[ \t]*[-*+]\s+\[([ xX])\]\s*/;

export function countChecklistItems(content: string): ChecklistSummary {
  let total = 0;
  let completed = 0;
  let inFence = false;
  for (const line of content.split("\n")) {
    if (/^[ \t]*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(CHECKBOX_LINE_RE);
    if (!match) continue;
    total += 1;
    if (match[1].toLowerCase() === "x") {
      completed += 1;
    }
  }
  return { total, completed };
}

export interface TextMetrics {
  words: number;
  characters: number;
  lines: number;
  readingMinutes: number;
}

export function computeTextMetrics(content: string): TextMetrics {
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = content.length;
  const lines = content ? content.split("\n").length : 0;
  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 220)) : 0;
  return { words, characters, lines, readingMinutes };
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - timestamp);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 45) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export interface FilterNotesOptions {
  scope: NoteScope;
  activeChatId: string | null;
  query: string;
  accentFilter: NoteAccent | null;
  tagFilter: string | null;
  sortBy: SortMode;
}

export function filterAndSortNotes(notes: readonly NoteRecord[], options: FilterNotesOptions): NoteRecord[] {
  const normalizedQuery = options.query.trim().toLowerCase();
  const filtered = notes.filter((note) => {
    if (options.scope === "trash") {
      if (note.trashedAt === null) return false;
    } else {
      if (note.trashedAt !== null) return false;
      if (options.scope === "pinned" && !note.pinned) return false;
      if (options.scope === "chat") {
        if (!options.activeChatId || note.chatId !== options.activeChatId) return false;
      }
    }

    if (options.accentFilter && note.accent !== options.accentFilter) {
      return false;
    }

    if (options.tagFilter && !note.tags.includes(options.tagFilter)) {
      return false;
    }

    if (normalizedQuery) {
      const haystack = `${note.title}\n${note.content}\n${note.tags.join(" ")}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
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
        sensitivity: "base",
      });
    }
    if (options.sortBy === "created") {
      return b.createdAt - a.createdAt;
    }
    return b.updatedAt - a.updatedAt;
  });
  return sorted;
}

export function collectAllTags(notes: readonly NoteRecord[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const note of notes) {
    if (note.trashedAt !== null) continue;
    for (const tag of note.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function serializeNoteToMarkdown(note: NoteRecord): string {
  const lines: string[] = [];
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
  return `${lines.join("\n").trimEnd()}\n`;
}

export function slugifyFilename(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "untitled-note";
}

export function parseImportedFile(
  filename: string,
  text: string,
): Array<{
  title?: string;
  content?: string;
  accent?: NoteAccent;
  tags?: string[];
  pinned?: boolean;
}> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json")) {
    try {
      const parsed = JSON.parse(text) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { notes?: unknown[] }).notes)
          ? (parsed as { notes: unknown[] }).notes
          : null;
      if (list) {
        return list
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => ({
            title: normalizeTitle(item.title),
            content: normalizeContent(item.content),
            accent: isNoteAccent(item.accent) ? item.accent : "default",
            tags: normalizeTags(item.tags),
            pinned: Boolean(item.pinned),
          }));
      }
    } catch {
      // Fall through to plain text import if JSON is malformed.
    }
  }

  const normalized = normalizeContent(text);
  const lines = normalized.split("\n");
  let title = filename.replace(/\.(md|markdown|txt)$/i, "").replace(/[-_]+/g, " ").trim();
  let content = normalized;

  const headingMatch = lines[0]?.match(/^#\s+(.+)$/);
  if (headingMatch) {
    title = headingMatch[1].trim();
    content = lines.slice(1).join("\n").replace(/^\n+/, "");
  }

  return [{ title: normalizeTitle(title), content, accent: "default", tags: [] }];
}
