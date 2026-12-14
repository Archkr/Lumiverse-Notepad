declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import {
  MAX_NOTES,
  applyNotePatch,
  createNoteId,
  createNoteRecord,
  normalizePreferences,
} from "./model";
import { clearUserCache, enqueueUserOperation, loadNotebook, saveNotebook } from "./storage";
import type { BackendToFrontend, FrontendToBackend, NotebookData } from "./types";

async function nextNoteId(): Promise<string> {
  try {
    const id = await spindle.uuid?.v4();
    if (typeof id === "string" && id.trim()) return id.trim();
  } catch {
    // Fall back to local generator.
  }
  return createNoteId();
}

function send(payload: BackendToFrontend, userId?: string, frontendSessionId?: string): void {
  if (frontendSessionId) {
    spindle.sendToFrontend(payload, userId, { frontendSessionId });
    return;
  }
  spindle.sendToFrontend(payload, userId);
}

function broadcastState(
  notebook: NotebookData,
  userId?: string,
  extra?: { requestId?: string; createdNoteId?: string; importedCount?: number },
): void {
  spindle.sendToFrontend(
    {
      type: "state",
      notebook,
      requestId: extra?.requestId,
      createdNoteId: extra?.createdNoteId,
      importedCount: extra?.importedCount,
    } satisfies BackendToFrontend,
    userId,
  );
}

async function handleMessage(
  raw: unknown,
  userId: string,
  frontendSessionId?: string,
): Promise<void> {
  if (!raw || typeof raw !== "object") return;
  const msg = raw as FrontendToBackend;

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
            id: msg.note.id && msg.note.id.trim() ? msg.note.id.trim() : await nextNoteId(),
          });
          const updated = await saveNotebook(
            {
              ...notebook,
              notes: [created, ...notebook.notes],
              preferences: {
                ...notebook.preferences,
                lastActiveNoteId: created.id,
              },
            },
            userId,
          );
          return { notebook: updated, createdNoteId: created.id };
        });
        broadcastState(result.notebook, userId, {
          requestId: msg.requestId,
          createdNoteId: result.createdNoteId,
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
            characterId: source.characterId,
          });
          const updated = await saveNotebook(
            {
              ...notebook,
              notes: [duplicate, ...notebook.notes],
              preferences: {
                ...notebook.preferences,
                lastActiveNoteId: duplicate.id,
              },
            },
            userId,
          );
          return { notebook: updated, createdNoteId: duplicate.id };
        });
        broadcastState(result.notebook, userId, {
          requestId: msg.requestId,
          createdNoteId: result.createdNoteId,
        });
        return;
      }

      case "trash_note": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const index = notebook.notes.findIndex((n) => n.id === msg.noteId);
          if (index === -1) return notebook;
          const nextNotes = [...notebook.notes];
          nextNotes[index] = {
            ...nextNotes[index],
            pinned: false,
            trashedAt: Date.now(),
          };
          const lastActiveNoteId =
            notebook.preferences.lastActiveNoteId === msg.noteId
              ? null
              : notebook.preferences.lastActiveNoteId;
          return saveNotebook(
            {
              ...notebook,
              notes: nextNotes,
              preferences: { ...notebook.preferences, lastActiveNoteId },
            },
            userId,
          );
        });
        broadcastState(updatedNotebook, userId, { requestId: msg.requestId });
        return;
      }

      case "restore_note": {
        const updatedNotebook = await enqueueUserOperation(userId, async () => {
          const notebook = await loadNotebook(userId);
          const index = notebook.notes.findIndex((n) => n.id === msg.noteId);
          if (index === -1) return notebook;
          const nextNotes = [...notebook.notes];
          nextNotes[index] = {
            ...nextNotes[index],
            trashedAt: null,
            updatedAt: Date.now(),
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
          const lastActiveNoteId =
            notebook.preferences.lastActiveNoteId === msg.noteId
              ? null
              : notebook.preferences.lastActiveNoteId;
          return saveNotebook(
            {
              ...notebook,
              notes: nextNotes,
              preferences: { ...notebook.preferences, lastActiveNoteId },
            },
            userId,
          );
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
            ...msg.patch,
          });
          if (
            nextPrefs.lastActiveNoteId &&
            !notebook.notes.some(
              (n) => n.id === nextPrefs.lastActiveNoteId && n.trashedAt === null,
            )
          ) {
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
          const created = await Promise.all(
            incoming.map(async (entry, idx) =>
              createNoteRecord({ ...entry, id: await nextNoteId() }, now + idx),
            ),
          );
          const updated = await saveNotebook(
            {
              ...notebook,
              notes: [...created, ...notebook.notes],
              preferences: {
                ...notebook.preferences,
                lastActiveNoteId: created[0]?.id ?? notebook.preferences.lastActiveNoteId,
              },
            },
            userId,
          );
          return { notebook: updated, createdNoteId: created[0]?.id, importedCount: created.length };
        });
        broadcastState(result.notebook, userId, {
          requestId: msg.requestId,
          createdNoteId: result.createdNoteId,
          importedCount: result.importedCount,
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
  void handleMessage(payload, userId, frontendSessionId);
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
    scope: "global",
  },
  {
    id: "notepad_new_chat",
    label: "Notepad: New Note for This Chat",
    description: "Create a note linked to the active chat in the Notepad side drawer",
    keywords: ["note", "notepad", "chat", "scratchpad", "memo"],
    scope: "chat",
  },
  {
    id: "notepad_search",
    label: "Notepad: Search Notes",
    description: "Open the Notepad side drawer and focus the search bar",
    keywords: ["note", "notepad", "find", "search"],
    scope: "global",
  },
]);

spindle.commands.onInvoked(async (commandId, context, origin) => {
  const userId = origin?.userId;
  const sessionId = origin?.frontendSessionId;

  if (commandId === "notepad_new") {
    send({ type: "command_action", action: "new_note" }, userId, sessionId);
  } else if (commandId === "notepad_new_chat") {
    send(
      {
        type: "command_action",
        action: "new_chat_note",
        chatId: context.chatId ?? null,
        characterId: context.characterId ?? null,
      },
      userId,
      sessionId,
    );
  } else if (commandId === "notepad_search") {
    send({ type: "command_action", action: "focus_search" }, userId, sessionId);
  }
});

spindle.log.info("Lumiverse Notepad backend ready.");
