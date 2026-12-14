export const NOTE_ACCENTS = [
  "default",
  "violet",
  "amber",
  "emerald",
  "rose",
  "sky",
] as const;

export type NoteAccent = (typeof NOTE_ACCENTS)[number];

export const NOTE_FONTS = ["sans", "serif", "mono"] as const;
export type NoteFont = (typeof NOTE_FONTS)[number];

export const SORT_MODES = ["updated", "created", "title"] as const;
export type SortMode = (typeof SORT_MODES)[number];

export type NoteScope = "all" | "chat" | "pinned" | "trash";

export interface NoteRecord {
  id: string;
  title: string;
  content: string;
  accent: NoteAccent;
  tags: string[];
  pinned: boolean;
  chatId: string | null;
  characterId: string | null;
  createdAt: number;
  updatedAt: number;
  trashedAt: number | null;
}

export interface NotebookPreferences {
  font: NoteFont;
  sortBy: SortMode;
  showFormattingBar: boolean;
  lastActiveNoteId: string | null;
}

export interface NotebookData {
  version: 1;
  revision: number;
  notes: NoteRecord[];
  preferences: NotebookPreferences;
}

export interface NoteDraftPatch {
  title?: string;
  content?: string;
  accent?: NoteAccent;
  tags?: string[];
  pinned?: boolean;
  chatId?: string | null;
  characterId?: string | null;
  trashedAt?: number | null;
}

export type NoteTemplateId = "blank" | "scratchpad" | "checklist" | "outline";

export type FrontendToBackend =
  | { type: "init"; requestId?: string }
  | {
      type: "create_note";
      requestId: string;
      note: {
        id?: string;
        title?: string;
        content?: string;
        accent?: NoteAccent;
        tags?: string[];
        pinned?: boolean;
        chatId?: string | null;
        characterId?: string | null;
      };
    }
  | {
      type: "update_note";
      requestId: string;
      noteId: string;
      patch: NoteDraftPatch;
    }
  | {
      type: "duplicate_note";
      requestId: string;
      noteId: string;
    }
  | {
      type: "trash_note";
      requestId: string;
      noteId: string;
    }
  | {
      type: "restore_note";
      requestId: string;
      noteId: string;
    }
  | {
      type: "delete_note_forever";
      requestId: string;
      noteId: string;
    }
  | {
      type: "empty_trash";
      requestId: string;
    }
  | {
      type: "update_preferences";
      requestId?: string;
      patch: Partial<NotebookPreferences>;
    }
  | {
      type: "import_notes";
      requestId: string;
      notes: Array<{
        title?: string;
        content?: string;
        accent?: NoteAccent;
        tags?: string[];
        pinned?: boolean;
        chatId?: string | null;
        characterId?: string | null;
      }>;
    };

export type BackendToFrontend =
  | {
      type: "state";
      requestId?: string;
      notebook: NotebookData;
      createdNoteId?: string;
      importedCount?: number;
    }
  | {
      type: "command_action";
      action: "new_note" | "new_chat_note" | "focus_search";
      chatId?: string | null;
      characterId?: string | null;
    }
  | {
      type: "error";
      requestId?: string;
      message: string;
    };
