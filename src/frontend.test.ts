import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import { setup } from "./frontend";
import { createNoteRecord } from "./model";
import type { BackendToFrontend, FrontendToBackend } from "./types";

describe("frontend side drawer UI", () => {
  let dom: JSDOM;
  let cleanup: (() => void) | null = null;
  let previousWindow: unknown;
  let previousDocument: unknown;
  let previousRAF: unknown;

  beforeEach(() => {
    dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
      url: "https://lumiverse.local/",
    });
    previousWindow = globalThis.window;
    previousDocument = globalThis.document;
    previousRAF = globalThis.requestAnimationFrame;

    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      HTMLElement: dom.window.HTMLElement,
      HTMLInputElement: dom.window.HTMLInputElement,
      HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
      requestAnimationFrame: (cb: FrameRequestCallback) => {
        cb(0);
        return 0;
      },
    });
  });

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      requestAnimationFrame: previousRAF,
    });
    dom.window.close();
  });

  function createMockContext(activeChat: { chatId: string | null; characterId: string | null } = { chatId: "chat-42", characterId: "char-1" }) {
    const drawerRoot = dom.window.document.createElement("div");
    dom.window.document.body.appendChild(drawerRoot);

    const sent: FrontendToBackend[] = [];
    const backendHandlers = new Set<(payload: unknown) => void>();
    const eventHandlers = new Map<string, Set<(payload: unknown) => void>>();
    let activatedCount = 0;

    const ctx = {
      dom: {
        addStyle: (css: string) => {
          const style = dom.window.document.createElement("style");
          style.textContent = css;
          dom.window.document.head.appendChild(style);
          return () => style.remove();
        },
      },
      ui: {
        registerDrawerTab: () => ({
          root: drawerRoot,
          tabId: "lumiverse_notepad:tab:notepad",
          setTitle: () => undefined,
          setShortName: () => undefined,
          setBadge: () => undefined,
          activate: () => {
            activatedCount += 1;
          },
          destroy: () => drawerRoot.remove(),
          onActivate: () => () => undefined,
        }),
        showContextMenu: async () => ({ selectedKey: null }),
        showConfirm: async () => ({ confirmed: true }),
        events: {
          onDrawerChange: () => () => undefined,
        },
      },
      events: {
        on: (event: string, handler: (payload: unknown) => void) => {
          if (!eventHandlers.has(event)) eventHandlers.set(event, new Set());
          eventHandlers.get(event)!.add(handler);
          return () => eventHandlers.get(event)?.delete(handler);
        },
        emit: () => undefined,
      },
      getActiveChat: () => activeChat,
      deferReady: () => undefined,
      ready: () => undefined,
      sendToBackend: (payload: unknown) => {
        sent.push(payload as FrontendToBackend);
      },
      onBackendMessage: (handler: (payload: unknown) => void) => {
        backendHandlers.add(handler);
        return () => backendHandlers.delete(handler);
      },
    } as unknown as SpindleFrontendContext;

    return {
      ctx,
      drawerRoot,
      sent,
      getActivatedCount: () => activatedCount,
      pushBackend: (payload: BackendToFrontend) => {
        for (const h of backendHandlers) h(payload);
      },
    };
  }

  it("renders templates when empty, creates a note, switches to Preview, and toggles checklist items", () => {
    const mock = createMockContext();
    cleanup = setup(mock.ctx);

    expect(mock.sent[0]?.type).toBe("init");

    // Empty library shows starter templates
    const templates = mock.drawerRoot.querySelectorAll(".ln-template-card");
    expect(templates.length).toBe(4);

    // Click "Quick checklist" template
    const checklistTpl = Array.from(templates).find((btn) =>
      btn.textContent?.includes("Quick checklist"),
    ) as HTMLButtonElement;
    checklistTpl.click();

    const createMsg = mock.sent.find((m) => m.type === "create_note");
    expect(createMsg).toBeDefined();

    // Editor opens immediately with title & textarea
    const titleInput = mock.drawerRoot.querySelector<HTMLInputElement>(".ln-title-input");
    const textarea = mock.drawerRoot.querySelector<HTMLTextAreaElement>(".ln-textarea");
    expect(titleInput?.value).toBe("Checklist");
    expect(textarea?.value).toContain("- [ ] First item");

    // Switch to Preview mode and check off the first item
    const previewBtn = Array.from(mock.drawerRoot.querySelectorAll<HTMLButtonElement>(".ln-mode-btn")).find(
      (b) => b.textContent?.includes("Preview"),
    )!;
    previewBtn.click();

    const firstBox = mock.drawerRoot.querySelector<HTMLInputElement>(".ln-md-checkbox");
    expect(firstBox).not.toBeNull();
    expect(firstBox!.checked).toBe(false);
    firstBox!.click();

    expect(textarea!.value).toContain("- [x] First item");
    const updateMsg = mock.sent.find((m) => m.type === "update_note");
    expect(updateMsg).toBeDefined();
  });

  it("hydrates from backend state, filters by This Chat, and handles command palette actions", () => {
    const mock = createMockContext({ chatId: "chat-99", characterId: "char-7" });
    cleanup = setup(mock.ctx);

    const chatNote = createNoteRecord({
      id: "n-chat",
      title: "Clues in the manor",
      content: "Check the conservatory.",
      chatId: "chat-99",
    });
    const globalNote = createNoteRecord({
      id: "n-global",
      title: "General ideas",
      content: "Rainy noir atmosphere.",
      pinned: true,
    });

    mock.pushBackend({
      type: "state",
      notebook: {
        version: 1,
        revision: 2,
        notes: [chatNote, globalNote],
        preferences: {
          font: "sans",
          sortBy: "updated",
          showFormattingBar: true,
          lastActiveNoteId: null,
        },
      },
    });

    const cards = mock.drawerRoot.querySelectorAll(".ln-card");
    expect(cards.length).toBe(2);
    // Pinned note appears first
    expect(cards[0]?.textContent).toContain("General ideas");

    // Switch scope to "This Chat"
    const chatScopeBtn = Array.from(mock.drawerRoot.querySelectorAll<HTMLButtonElement>(".ln-scope-pill")).find(
      (b) => b.textContent?.includes("This Chat"),
    )!;
    chatScopeBtn.click();

    const filteredCards = mock.drawerRoot.querySelectorAll(".ln-card");
    expect(filteredCards.length).toBe(1);
    expect(filteredCards[0]?.textContent).toContain("Clues in the manor");

    // Command action activates drawer and opens a new chat-linked note
    mock.pushBackend({
      type: "command_action",
      action: "new_chat_note",
      chatId: "chat-99",
      characterId: "char-7",
    });
    expect(mock.getActivatedCount()).toBe(1);
    expect(mock.drawerRoot.querySelector(".ln-editor")).not.toBeNull();
  });
});
