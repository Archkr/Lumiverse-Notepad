import { describe, expect, it } from "bun:test";
import {
  applyNotePatch,
  buildNoteSnippet,
  collectAllTags,
  computeTextMetrics,
  countChecklistItems,
  createNoteRecord,
  deriveDisplayTitle,
  filterAndSortNotes,
  normalizeNotebook,
  parseImportedFile,
  sanitizeTag,
  serializeNoteToMarkdown,
  slugifyFilename,
} from "./model";

describe("model", () => {
  it("sanitizes and deduplicates tags cleanly", () => {
    expect(sanitizeTag("  #Plot Ideas!! ")).toBe("plot-ideas");
    const note = createNoteRecord({ tags: ["#Plot", "plot", "  World Building ", ""] });
    expect(note.tags).toEqual(["plot", "world-building"]);
  });

  it("derives display title and snippet when title is blank", () => {
    const note = createNoteRecord({
      title: "",
      content: "## Opening Beat\n- [ ] Meet the courier\nKeep an eye on the clock.",
    });
    expect(deriveDisplayTitle(note)).toBe("Opening Beat");
    expect(buildNoteSnippet(note)).toBe("Meet the courier · Keep an eye on the clock.");
  });

  it("counts checklist items while ignoring fenced code blocks", () => {
    const content = [
      "- [x] Done task",
      "- [ ] Open task",
      "```md",
      "- [ ] Not a real task",
      "```",
      "* [X] Also done",
    ].join("\n");
    expect(countChecklistItems(content)).toEqual({ total: 3, completed: 2 });
  });

  it("computes word, char, and reading time metrics", () => {
    expect(computeTextMetrics("")).toEqual({ words: 0, characters: 0, lines: 0, readingMinutes: 0 });
    expect(computeTextMetrics("hello world\nsecond line")).toEqual({
      words: 4,
      characters: 23,
      lines: 2,
      readingMinutes: 1,
    });
  });

  it("filters by scope, chatId, accent, tag, query, and sorts pinned first", () => {
    const a = createNoteRecord({ id: "a", title: "Alpha", content: "rainy cafe", accent: "sky", tags: ["scene"], chatId: "chat-1" }, 100);
    const b = createNoteRecord({ id: "b", title: "Beta", content: "secret key", pinned: true, accent: "violet", tags: ["clue"], chatId: "chat-2" }, 50);
    const c = createNoteRecord({ id: "c", title: "Gamma", content: "trashed draft" }, 200);
    c.trashedAt = 300;

    const all = filterAndSortNotes([a, b, c], {
      scope: "all",
      activeChatId: "chat-1",
      query: "",
      accentFilter: null,
      tagFilter: null,
      sortBy: "updated",
    });
    expect(all.map((n) => n.id)).toEqual(["b", "a"]);

    const chatOnly = filterAndSortNotes([a, b, c], {
      scope: "chat",
      activeChatId: "chat-1",
      query: "",
      accentFilter: null,
      tagFilter: null,
      sortBy: "updated",
    });
    expect(chatOnly.map((n) => n.id)).toEqual(["a"]);

    const trashOnly = filterAndSortNotes([a, b, c], {
      scope: "trash",
      activeChatId: "chat-1",
      query: "",
      accentFilter: null,
      tagFilter: null,
      sortBy: "updated",
    });
    expect(trashOnly.map((n) => n.id)).toEqual(["c"]);

    const search = filterAndSortNotes([a, b, c], {
      scope: "all",
      activeChatId: null,
      query: "SECRET",
      accentFilter: "violet",
      tagFilter: "clue",
      sortBy: "title",
    });
    expect(search.map((n) => n.id)).toEqual(["b"]);
  });

  it("collects tags from live notes only", () => {
    const n1 = createNoteRecord({ tags: ["plot", "npc"] });
    const n2 = createNoteRecord({ tags: ["plot"] });
    const n3 = createNoteRecord({ tags: ["deleted"] });
    n3.trashedAt = Date.now();
    expect(collectAllTags([n1, n2, n3])).toEqual([
      { tag: "plot", count: 2 },
      { tag: "npc", count: 1 },
    ]);
  });

  it("exports markdown and parses markdown and json imports", () => {
    const note = createNoteRecord({ title: "Chapter One", tags: ["draft"], content: "Hello world" });
    const md = serializeNoteToMarkdown(note);
    expect(md).toBe("# Chapter One\n\n#draft\n\nHello world\n");
    expect(slugifyFilename("Chapter One: Rain!")).toBe("chapter-one-rain");

    const fromMd = parseImportedFile("my-ideas.md", "# Custom Title\n\nBody text");
    expect(fromMd).toEqual([{ title: "Custom Title", content: "Body text", accent: "default", tags: [] }]);

    const fromJson = parseImportedFile(
      "backup.json",
      JSON.stringify({ notes: [{ title: "Saved", content: "Hi", accent: "rose", tags: ["keep"], pinned: true }] }),
    );
    expect(fromJson).toEqual([{ title: "Saved", content: "Hi", accent: "rose", tags: ["keep"], pinned: true }]);
  });

  it("normalizes notebook payloads safely and preserves updatedAt only on content changes", () => {
    const note = createNoteRecord({ title: "Start", content: "Body" }, 1000);
    const pinnedOnly = applyNotePatch(note, { pinned: true }, 2000);
    expect(pinnedOnly.pinned).toBe(true);
    expect(pinnedOnly.updatedAt).toBe(1000);

    const edited = applyNotePatch(pinnedOnly, { content: "Body updated" }, 3000);
    expect(edited.updatedAt).toBe(3000);

    const notebook = normalizeNotebook({
      version: 1,
      revision: 4,
      notes: [edited],
      preferences: { font: "serif", sortBy: "title", lastActiveNoteId: "missing" },
    });
    expect(notebook.preferences.font).toBe("serif");
    expect(notebook.preferences.lastActiveNoteId).toBeNull();
  });
});
