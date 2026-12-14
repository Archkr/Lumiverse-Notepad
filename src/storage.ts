declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import { createEmptyNotebook, normalizeNotebook } from "./model";
import type { NotebookData } from "./types";

const NOTEBOOK_PATH = "notes/notebook.json";

const userQueues = new Map<string, Promise<unknown>>();
const userCache = new Map<string, NotebookData>();

function queueKey(userId: string | undefined): string {
  return userId && userId.trim() ? userId.trim() : "__default__";
}

export function enqueueUserOperation<T>(
  userId: string | undefined,
  task: () => Promise<T>,
): Promise<T> {
  const key = queueKey(userId);
  const previous = userQueues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const tracked = next.finally(() => {
    if (userQueues.get(key) === tracked) {
      userQueues.delete(key);
    }
  });
  userQueues.set(key, tracked);
  return next;
}

export async function loadNotebook(userId?: string): Promise<NotebookData> {
  const key = queueKey(userId);
  const cached = userCache.get(key);
  if (cached) return cached;
  const raw = await spindle.userStorage.getJson<unknown>(NOTEBOOK_PATH, {
    fallback: createEmptyNotebook(),
    userId,
  });
  const normalized = normalizeNotebook(raw);
  userCache.set(key, normalized);
  return normalized;
}

export async function saveNotebook(notebook: NotebookData, userId?: string): Promise<NotebookData> {
  const key = queueKey(userId);
  const next: NotebookData = {
    ...notebook,
    version: 1,
    revision: notebook.revision + 1,
  };
  await spindle.userStorage.setJson(NOTEBOOK_PATH, next, { indent: 2, userId });
  userCache.set(key, next);
  return next;
}

export function clearUserCache(userId?: string): void {
  if (!userId) {
    userCache.clear();
    return;
  }
  userCache.delete(queueKey(userId));
}
