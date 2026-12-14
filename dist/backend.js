// @bun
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

// src/storage.ts
var NOTEBOOK_PATH = "notes/notebook.json";
var userQueues = new Map;
var userCache = new Map;
function queueKey(userId) {
  return userId && userId.trim() ? userId.trim() : "__default__";
}
function enqueueUserOperation(userId, task) {
  const key = queueKey(userId);
  const previous = userQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {
    return;
  }).then(task);
  const tracked = next.finally(() => {
    if (userQueues.get(key) === tracked) {
      userQueues.delete(key);
    }
  });
  userQueues.set(key, tracked);
  return next;
}
async function loadNotebook(userId) {
  const key = queueKey(userId);
  const cached = userCache.get(key);
  if (cached)
    return cached;
  const raw = await spindle.userStorage.getJson(NOTEBOOK_PATH, {
    fallback: createEmptyNotebook(),
    userId
  });
  const normalized = normalizeNotebook(raw);
  userCache.set(key, normalized);
  return normalized;
}
async function saveNotebook(notebook, userId) {
  const key = queueKey(userId);
  const next = {
    ...notebook,
    version: 1,
    revision: notebook.revision + 1
  };
  await spindle.userStorage.setJson(NOTEBOOK_PATH, next, { indent: 2, userId });
  userCache.set(key, next);
  return next;
}
function clearUserCache(userId) {
  if (!userId) {
    userCache.clear();
    return;
  }
  userCache.delete(queueKey(userId));
}

// src/backend.ts
async function nextNoteId() {
  try {
    const id = await spindle.uuid?.v4();
    if (typeof id === "string" && id.trim())
      return id.trim();
  } catch {}
  return createNoteId();
}
function send(payload, userId, frontendSessionId) {
  if (frontendSessionId) {
    spindle.sendToFrontend(payload, userId, { frontendSessionId });
    return;
  }
  spindle.sendToFrontend(payload, userId);
}
function broadcastState(notebook, userId, extra) {
  spindle.sendToFrontend({
    type: "state",
    notebook,
    requestId: extra?.requestId,
    createdNoteId: extra?.createdNoteId,
    importedCount: extra?.importedCount
  }, userId);
}
async function handleMessage(raw, userId, frontendSessionId) {
  if (!raw || typeof raw !== "object")
    return;
  const msg = raw;
  try {
    switch (msg.type) {
      case "init": {
        const notebook = await enqueueUserOperation(userId, () => loadNotebook(userId));
        send({ type: "state", requestId: msg.requestId, notebook }, userId, frontendSessionId);
        return;
      }
      case "create_note": {
        const result = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          if (notebook.notes.length >= MAX_NOTES) {
            throw new Error(`Notebook limit reached (${MAX_NOTES} notes). Empty trash or delete older notes first.`);
          }
          const created = createNoteRecord({
            ...msg.note,
            id: msg.note.id && msg.note.id.trim() ? msg.note.id.trim() : await nextNoteId()
          });
          const updated = await saveNotebook({
            ...notebook,
            notes: [created, ...notebook.notes],
            preferences: {
              ...notebook.preferences,
              lastActiveNoteId: created.id
            }
          }, userId);
          return { notebook: updated, createdNoteId: created.id };
        });
        broadcastState(result.notebook, userId, {
          requestId: msg.requestId,
          createdNoteId: result.createdNoteId
        });
        return;
      }
      case "update_note": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const index = notebook.notes.findIndex((n) => n.id === msg.noteId);
          if (index === -1) {
            throw new Error("Note no longer exists.");
          }
          const nextNotes = [...notebook.notes];
          nextNotes[index] = applyNotePatch(nextNotes[index], msg.patch);
          return saveNotebook({ ...notebook, notes: nextNotes }, userId);
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }
      case "duplicate_note": {
        const result = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          if (notebook.notes.length >= MAX_NOTES) {
            throw new Error(`Notebook limit reached (${MAX_NOTES} notes).`);
          }
          const source = notebook.notes.find((n) => n.id === msg.noteId);
          if (!source) {
            throw new Error("Note not found.");
          }
          const copyTitle = source.title.trim() ? `${source.title.trim()} (Copy)` : "";
          const duplicate = createNoteRecord({
            id: await nextNoteId(),
            title: copyTitle,
            content: source.content,
            accent: source.accent,
            tags: [...source.tags],
            pinned: false,
            chatId: source.chatId,
            characterId: source.characterId
          });
          const updated = await saveNotebook({
            ...notebook,
            notes: [duplicate, ...notebook.notes],
            preferences: {
              ...notebook.preferences,
              lastActiveNoteId: duplicate.id
            }
          }, userId);
          return { notebook: updated, createdNoteId: duplicate.id };
        });
        broadcastState(result.notebook, userId, {
          requestId: msg.requestId,
          createdNoteId: result.createdNoteId
        });
        return;
      }
      case "trash_note": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const index = notebook.notes.findIndex((n) => n.id === msg.noteId);
          if (index === -1)
            return notebook;
          const nextNotes = [...notebook.notes];
          nextNotes[index] = {
            ...nextNotes[index],
            pinned: false,
            trashedAt: Date.now()
          };
          const lastActiveNoteId = notebook.preferences.lastActiveNoteId === msg.noteId ? null : notebook.preferences.lastActiveNoteId;
          return saveNotebook({
            ...notebook,
            notes: nextNotes,
            preferences: { ...notebook.preferences, lastActiveNoteId }
          }, userId);
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }
      case "restore_note": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const index = notebook.notes.findIndex((n) => n.id === msg.noteId);
          if (index === -1)
            return notebook;
          const nextNotes = [...notebook.notes];
          nextNotes[index] = {
            ...nextNotes[index],
            trashedAt: null,
            updatedAt: Date.now()
          };
          return saveNotebook({ ...notebook, notes: nextNotes }, userId);
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }
      case "delete_note_forever": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const nextNotes = notebook.notes.filter((n) => n.id !== msg.noteId);
          const lastActiveNoteId = notebook.preferences.lastActiveNoteId === msg.noteId ? null : notebook.preferences.lastActiveNoteId;
          return saveNotebook({
            ...notebook,
            notes: nextNotes,
            preferences: { ...notebook.preferences, lastActiveNoteId }
          }, userId);
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }
      case "empty_trash": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const nextNotes = notebook.notes.filter((n) => n.trashedAt === null);
          return saveNotebook({ ...notebook, notes: nextNotes }, userId);
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }
      case "update_preferences": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const nextPrefs = normalizePreferences({
            ...notebook.preferences,
            ...msg.patch
          });
          if (nextPrefs.lastActiveNoteId && !notebook.notes.some((n) => n.id === nextPrefs.lastActiveNoteId && n.trashedAt === null)) {
            nextPrefs.lastActiveNoteId = null;
          }
          return saveNotebook({ ...notebook, preferences: nextPrefs }, userId);
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }
      case "import_notes": {
        const result = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const available = Math.max(0, MAX_NOTES - notebook.notes.length);
          const incoming = msg.notes.slice(0, available);
          if (incoming.length === 0) {
            throw new Error(`Notebook limit reached (${MAX_NOTES} notes).`);
          }
          const now = Date.now();
          const created = await Promise.all(incoming.map(async (entry, idx) => createNoteRecord({ ...entry, id: await nextNoteId() }, now + idx)));
          const updated = await saveNotebook({
            ...notebook,
            notes: [...created, ...notebook.notes],
            preferences: {
              ...notebook.preferences,
              lastActiveNoteId: created[0]?.id ?? notebook.preferences.lastActiveNoteId
            }
          }, userId);
          return { notebook: updated, createdNoteId: created[0]?.id, importedCount: created.length };
        });
        broadcastState(result.notebook, userId, {
          requestId: msg.requestId,
          createdNoteId: result.createdNoteId,
          importedCount: result.importedCount
        });
        return;
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save notepad changes.";
    spindle.log.error(`Notepad backend error (${msg.type}): ${message}`);
    const requestId = "requestId" in msg ? msg.requestId : undefined;
    send({ type: "error", requestId, message }, userId, frontendSessionId);
  }
}
spindle.onFrontendMessage((payload, userId, frontendSessionId) => {
  handleMessage(payload, userId, frontendSessionId);
});
spindle.on("USER_LOGGED_OUT", (_payload, userId) => {
  clearUserCache(userId);
});
spindle.commands.register([
  {
    id: "notepad_new",
    label: "Notepad: New Note",
    description: "Create a fresh note and open it in the Notepad side drawer",
    keywords: ["note", "notepad", "scratchpad", "write", "new", "memo"],
    scope: "global"
  },
  {
    id: "notepad_new_chat",
    label: "Notepad: New Note for This Chat",
    description: "Create a note linked to the active chat in the Notepad side drawer",
    keywords: ["note", "notepad", "chat", "scratchpad", "memo"],
    scope: "chat"
  },
  {
    id: "notepad_search",
    label: "Notepad: Search Notes",
    description: "Open the Notepad side drawer and focus the search bar",
    keywords: ["note", "notepad", "find", "search"],
    scope: "global"
  }
]);
spindle.commands.onInvoked(async (commandId, context, origin) => {
  const userId = origin?.userId;
  const sessionId = origin?.frontendSessionId;
  if (commandId === "notepad_new") {
    send({ type: "command_action", action: "new_note" }, userId, sessionId);
  } else if (commandId === "notepad_new_chat") {
    send({
      type: "command_action",
      action: "new_chat_note",
      chatId: context.chatId ?? null,
      characterId: context.characterId ?? null
    }, userId, sessionId);
  } else if (commandId === "notepad_search") {
    send({ type: "command_action", action: "focus_search" }, userId, sessionId);
  }
});
spindle.log.info("Lumiverse Notepad backend ready.");
