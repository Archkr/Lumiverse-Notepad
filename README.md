# Lumiverse Notepad

A refined, theme-native **side-drawer notepad** extension for [Lumiverse](https://lumiverse.chat) — zero gated permissions required.

## Highlights

- **Side Drawer Native**: Lives directly in Lumiverse's side drawer (`Notes`) and adapts automatically to your theme, accent color, dark/light mode, glass mode, and drawer width.
- **Library & Focused Editor**:
  - Instant search (`/` shortcut), **All / This Chat / Pinned / Trash** scope pills, color accent dots, inline `#tags`, and sorting (recently edited, created, title).
  - Starter templates (**Blank note**, **Session notes**, **Quick checklist**, **Scene outline**).
  - Soft-delete **Trash** with one-click **Undo**, restore, and confirmation before permanent deletion.
- **Thoughtful Writing Experience**:
  - Borderless editorial title, 6 subtle note accent colors, switchable typography (**Sans**, **Editorial Serif**, **Monospace**), and a collapsible formatting bar.
  - Smart `Enter` continuation for bullets, numbered lists, and `- [ ]` checklists; `Tab` / `Shift+Tab` indent/outdent; `Ctrl/Cmd+B/I/E`, `Ctrl/Cmd+Shift+X`, `Ctrl/Cmd+Shift+P` (Preview), and `Ctrl/Cmd+S`.
  - **Write / Preview** toggle with safe Markdown rendering, one-click code block copy, and **interactive checkboxes** you can check off directly in Preview mode.
- **Chat-Linked Notes**: Link notes to the active conversation so story threads, cues, or reminders stay right beside your chat.
- **Synced & Portable**: Auto-saved per user via `spindle.userStorage`, with single-note `.md` export and full `.json` backup/import (`.md`, `.txt`, `.json`).
- **Command Palette Integration**: `Notepad: New Note`, `Notepad: New Note for This Chat`, and `Notepad: Search Notes` in `Ctrl/Cmd+K`.

## Development

```bash
bun install
bun run typecheck
bun test
bun run build
```

Built bundles are committed under `dist/backend.js` and `dist/frontend.js` as expected by `spindle.json`.
