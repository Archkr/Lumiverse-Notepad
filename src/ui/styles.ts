export const NOTEPAD_CSS = `
/* ── Lumiverse Notepad — Editorial Side Drawer Surface ── */

.ln-root {
  --ln-text: var(--lumiverse-text, #f0eff5);
  --ln-muted: var(--lumiverse-text-muted, rgba(255, 255, 255, 0.65));
  --ln-dim: var(--lumiverse-text-dim, rgba(255, 255, 255, 0.42));
  --ln-bg: var(--lumiverse-surface, rgba(24, 21, 34, 0.92));
  --ln-surface: var(--lumiverse-surface-raised, rgba(35, 30, 48, 0.85));
  --ln-hover: var(--lumiverse-surface-hover, rgba(45, 40, 58, 0.9));
  --ln-fill: var(--lumiverse-fill-subtle, rgba(255, 255, 255, 0.04));
  --ln-fill-hover: var(--lumiverse-fill-hover, rgba(255, 255, 255, 0.08));
  --ln-input-bg: var(--lumiverse-input-bg, rgba(0, 0, 0, 0.16));
  --ln-border: var(--lumiverse-border, rgba(147, 112, 219, 0.14));
  --ln-border-hover: var(--lumiverse-border-hover, rgba(147, 112, 219, 0.28));
  --ln-primary: var(--lumiverse-primary, #9370db);
  --ln-primary-hover: var(--lumiverse-primary-hover, #a784ef);
  --ln-primary-soft: var(--lumiverse-primary-soft, rgba(147, 112, 219, 0.16));
  --ln-primary-text: var(--lumiverse-primary-text, #c6a5ff);
  --ln-success: var(--lumiverse-success, #22c55e);
  --ln-warning: var(--lumiverse-warning, #f59e0b);
  --ln-danger: var(--lumiverse-danger, #ef4444);
  --ln-radius-sm: var(--lumiverse-radius-sm, 6px);
  --ln-radius: var(--lumiverse-radius, 9px);
  --ln-radius-lg: var(--lumiverse-radius-lg, 13px);
  --ln-font-sans: var(--lumiverse-font-family, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif);
  --ln-font-serif: "Iowan Old Style", "Palatino Linotype", Georgia, "Times New Roman", serif;
  --ln-font-mono: var(--lumiverse-font-mono, "SF Mono", "Menlo", "Consolas", monospace);
  --ln-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* Note Accent Swatches */
  --ln-swatch-default: var(--ln-primary);
  --ln-swatch-violet: #a78bfa;
  --ln-swatch-amber: #f59e0b;
  --ln-swatch-emerald: #34d399;
  --ln-swatch-rose: #fb7185;
  --ln-swatch-sky: #38bdf8;
  --ln-note-accent: var(--ln-primary);

  container-type: inline-size;
  container-name: notepad;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  flex: 1 1 0;
  min-height: 0;
  padding-bottom: 12px;
  color: var(--ln-text);
  font-family: var(--ln-font-sans);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.ln-banner-slot {
  flex: 0 0 auto;
}

.ln-view-slot {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  height: 100%;
}

.ln-root *, .ln-root *::before, .ln-root *::after {
  box-sizing: border-box;
}

.ln-root [hidden] {
  display: none !important;
}

.ln-root :where(button, input, textarea) {
  font: inherit;
  color: inherit;
}

.ln-root[data-accent="default"] { --ln-note-accent: var(--ln-primary); }
.ln-root[data-accent="violet"]  { --ln-note-accent: var(--ln-swatch-violet); }
.ln-root[data-accent="amber"]   { --ln-note-accent: var(--ln-swatch-amber); }
.ln-root[data-accent="emerald"] { --ln-note-accent: var(--ln-swatch-emerald); }
.ln-root[data-accent="rose"]    { --ln-note-accent: var(--ln-swatch-rose); }
.ln-root[data-accent="sky"]     { --ln-note-accent: var(--ln-swatch-sky); }

/* ── Icons & Buttons ── */

.ln-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
}

.ln-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.ln-icon-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--ln-radius-sm);
  background: transparent;
  color: var(--ln-muted);
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, transform 140ms var(--ln-ease);
}

.ln-icon-btn:hover:not(:disabled) {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
  border-color: var(--ln-border);
}

.ln-icon-btn:active:not(:disabled) {
  transform: scale(0.95);
}

.ln-icon-btn.is-active {
  color: var(--ln-note-accent);
  background: color-mix(in srgb, var(--ln-note-accent) 14%, transparent);
  border-color: color-mix(in srgb, var(--ln-note-accent) 32%, var(--ln-border));
}

.ln-icon-btn.is-danger:hover:not(:disabled) {
  color: var(--ln-danger);
  background: color-mix(in srgb, var(--ln-danger) 12%, transparent);
  border-color: color-mix(in srgb, var(--ln-danger) 30%, transparent);
}

.ln-icon-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.ln-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-surface);
  color: var(--ln-text);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.005em;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms var(--ln-ease), box-shadow 160ms ease;
}

.ln-btn:hover:not(:disabled) {
  background: var(--ln-hover);
  border-color: var(--ln-border-hover);
}

.ln-btn:active:not(:disabled) {
  transform: translateY(0.5px) scale(0.985);
}

.ln-btn-primary {
  border-color: color-mix(in srgb, var(--ln-primary) 55%, var(--ln-border));
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ln-primary) 92%, white 8%),
    var(--ln-primary)
  );
  color: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.22);
}

.ln-btn-primary:hover:not(:disabled) {
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ln-primary-hover) 94%, white 6%),
    var(--ln-primary-hover)
  );
  border-color: var(--ln-primary-hover);
  box-shadow: 0 4px 12px color-mix(in srgb, var(--ln-primary) 30%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.26);
}

.ln-btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--ln-muted);
}

.ln-btn-ghost:hover:not(:disabled) {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
  border-color: var(--ln-border);
}

.ln-btn-danger {
  color: var(--ln-danger);
  border-color: color-mix(in srgb, var(--ln-danger) 30%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-danger) 8%, var(--ln-surface));
}

.ln-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ln-danger) 16%, var(--ln-surface));
  border-color: color-mix(in srgb, var(--ln-danger) 50%, var(--ln-border));
}

.ln-btn-sm {
  height: 27px;
  padding: 0 9px;
  font-size: 11.5px;
  border-radius: var(--ln-radius-sm);
}

.ln-root :where(button, input, textarea):focus-visible {
  outline: 2px solid color-mix(in srgb, var(--ln-primary) 80%, transparent);
  outline-offset: 2px;
}

/* ── Banner / Undo Toast ── */

.ln-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  margin-bottom: 10px;
  border: 1px solid var(--ln-border);
  border-left: 3px solid var(--ln-primary);
  border-radius: var(--ln-radius);
  background: var(--ln-surface);
  font-size: 12px;
  color: var(--ln-text);
  animation: ln-slide-in 180ms var(--ln-ease);
}

.ln-banner[data-tone="error"] {
  border-left-color: var(--ln-danger);
}

.ln-banner[data-tone="success"] {
  border-left-color: var(--ln-success);
}

.ln-banner-copy {
  min-width: 0;
  flex: 1;
}

.ln-banner-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

/* ── Library View ── */

.ln-library {
  display: flex;
  flex-direction: column;
  gap: 11px;
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  padding: 2px 2px 0;
  animation: ln-fade-in 170ms var(--ln-ease);
}

.ln-lib-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ln-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.ln-brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 10px;
  color: var(--ln-primary-text);
  border: 1px solid color-mix(in srgb, var(--ln-primary) 32%, var(--ln-border));
  background: linear-gradient(
    145deg,
    color-mix(in srgb, var(--ln-primary) 22%, transparent),
    color-mix(in srgb, var(--ln-primary) 6%, var(--ln-surface))
  );
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.ln-brand-mark > svg {
  width: 18px;
  height: 18px;
}

.ln-brand-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.ln-brand-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ln-brand-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.ln-count-pill {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid var(--ln-border);
  background: var(--ln-fill);
  color: var(--ln-muted);
  font-size: 10.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.ln-brand-sub {
  font-size: 11px;
  color: var(--ln-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ln-header-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

/* Search Bar */

.ln-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.ln-search-icon {
  position: absolute;
  left: 10px;
  color: var(--ln-dim);
  pointer-events: none;
  width: 14px;
  height: 14px;
}

.ln-search-input {
  width: 100%;
  height: 35px;
  padding: 0 32px 0 32px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-input-bg);
  color: var(--ln-text);
  font-size: 12.5px;
  transition: border-color 140ms ease, background 140ms ease, box-shadow 140ms ease;
}

.ln-search-input::placeholder {
  color: var(--ln-dim);
}

.ln-search-input:focus {
  outline: none;
  border-color: color-mix(in srgb, var(--ln-primary) 55%, var(--ln-border));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ln-primary) 14%, transparent);
}

.ln-search-clear {
  position: absolute;
  right: 5px;
  width: 24px;
  height: 24px;
}

.ln-search-kbd {
  position: absolute;
  right: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border: 1px solid var(--ln-border);
  border-radius: 4px;
  background: var(--ln-fill);
  color: var(--ln-dim);
  font-family: var(--ln-font-mono);
  font-size: 10px;
  pointer-events: none;
}

/* Scope & Filter Strip */

.ln-scope-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ln-scopes {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-fill);
  overflow-x: auto;
  scrollbar-width: none;
  min-width: 0;
  flex: 1;
}

.ln-scopes::-webkit-scrollbar {
  display: none;
}

.ln-scope-pill {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: calc(var(--ln-radius) - 3px);
  background: transparent;
  color: var(--ln-muted);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  flex: 1 0 auto;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}

.ln-scope-pill:hover {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
}

.ln-scope-pill.is-active {
  color: var(--ln-primary-text);
  background: var(--ln-primary-soft);
  border-color: color-mix(in srgb, var(--ln-primary) 28%, transparent);
}

.ln-scope-count {
  font-size: 10px;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}

.ln-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ln-success);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ln-success) 20%, transparent);
  flex: 0 0 auto;
}

/* Filter Meta Row (accent dots + tag chips) */

.ln-filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ln-swatch-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ln-swatch-dot {
  appearance: none;
  position: relative;
  width: 15px;
  height: 15px;
  padding: 0;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  background: var(--dot-color);
  cursor: pointer;
  transition: transform 140ms var(--ln-ease), box-shadow 140ms ease, opacity 140ms ease;
  opacity: 0.72;
}

.ln-swatch-dot:hover {
  transform: scale(1.16);
  opacity: 1;
}

.ln-swatch-dot.is-active {
  opacity: 1;
  transform: scale(1.12);
  box-shadow: 0 0 0 2px var(--ln-bg), 0 0 0 3.5px var(--dot-color);
}

.ln-tag-rail {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 1px 0;
}

.ln-tag-rail::-webkit-scrollbar {
  display: none;
}

.ln-tag-filter {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--ln-border);
  border-radius: 999px;
  background: var(--ln-fill);
  color: var(--ln-muted);
  font-size: 11px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
  transition: all 140ms ease;
}

.ln-tag-filter:hover {
  color: var(--ln-text);
  border-color: var(--ln-border-hover);
}

.ln-tag-filter.is-active {
  color: var(--ln-primary-text);
  border-color: color-mix(in srgb, var(--ln-primary) 40%, var(--ln-border));
  background: var(--ln-primary-soft);
}

/* Section Labels & Note Cards */

.ln-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 8px;
}

.ln-group-label {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  padding: 0 2px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ln-dim);
}

.ln-group-label .ln-icon {
  width: 11px;
  height: 11px;
}

.ln-card {
  --card-accent: var(--ln-border-hover);
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 11px 12px 10px 14px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius-lg);
  background: linear-gradient(
    155deg,
    color-mix(in srgb, var(--ln-surface) 94%, var(--card-accent) 6%),
    var(--ln-surface)
  );
  cursor: pointer;
  text-align: left;
  overflow: hidden;
  transition: transform 160ms var(--ln-ease), border-color 160ms ease, background 160ms ease, box-shadow 180ms ease;
}

.ln-card::before {
  content: "";
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--card-accent);
  opacity: 0.7;
  transition: opacity 160ms ease, top 160ms var(--ln-ease), bottom 160ms var(--ln-ease);
}

.ln-card[data-accent="default"] { --card-accent: var(--ln-border-hover); }
.ln-card[data-accent="default"].is-pinned { --card-accent: var(--ln-primary); }
.ln-card[data-accent="violet"]  { --card-accent: var(--ln-swatch-violet); }
.ln-card[data-accent="amber"]   { --card-accent: var(--ln-swatch-amber); }
.ln-card[data-accent="emerald"] { --card-accent: var(--ln-swatch-emerald); }
.ln-card[data-accent="rose"]    { --card-accent: var(--ln-swatch-rose); }
.ln-card[data-accent="sky"]     { --card-accent: var(--ln-swatch-sky); }

.ln-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--card-accent) 48%, var(--ln-border-hover));
  background: linear-gradient(
    155deg,
    color-mix(in srgb, var(--ln-hover) 92%, var(--card-accent) 8%),
    var(--ln-hover)
  );
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
}

.ln-card:hover::before {
  opacity: 1;
  top: 5px;
  bottom: 5px;
}

.ln-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.ln-card-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.3;
  color: var(--ln-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
}

.ln-card-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  margin: -4px -5px -4px 0;
  opacity: 0.55;
  transition: opacity 140ms ease;
}

.ln-card:hover .ln-card-actions,
.ln-card:focus-within .ln-card-actions,
.ln-card.is-pinned .ln-card-actions {
  opacity: 1;
}

.ln-card-actions .ln-icon-btn {
  width: 25px;
  height: 25px;
}

.ln-card-actions .ln-icon {
  width: 13px;
  height: 13px;
}

.ln-card-snippet {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ln-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.ln-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
  flex-wrap: wrap;
}

.ln-card-badges {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  min-width: 0;
}

.ln-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 19px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid var(--ln-border);
  background: var(--ln-fill);
  color: var(--ln-muted);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}

.ln-badge .ln-icon {
  width: 10.5px;
  height: 10.5px;
}

.ln-badge-chat {
  color: var(--ln-primary-text);
  border-color: color-mix(in srgb, var(--ln-primary) 28%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-primary) 10%, transparent);
}

.ln-badge-done {
  color: var(--ln-success);
  border-color: color-mix(in srgb, var(--ln-success) 32%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-success) 10%, transparent);
}

.ln-card-time {
  font-size: 10.5px;
  color: var(--ln-dim);
  white-space: nowrap;
  margin-left: auto;
}

/* Trash Banner */

.ln-trash-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--ln-danger) 24%, var(--ln-border));
  border-radius: var(--ln-radius);
  background: color-mix(in srgb, var(--ln-danger) 7%, var(--ln-surface));
  font-size: 11.5px;
  color: var(--ln-muted);
}

/* Empty State & Templates */

.ln-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  margin-top: 12px;
  padding: 24px 16px 20px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius-lg);
  background:
    radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--ln-primary) 13%, transparent), transparent 62%),
    var(--ln-surface);
}

.ln-empty-glyph {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--ln-primary) 30%, var(--ln-border));
  background: color-mix(in srgb, var(--ln-primary) 13%, var(--ln-fill));
  color: var(--ln-primary-text);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--ln-primary) 14%, transparent);
}

.ln-empty-glyph > svg {
  width: 24px;
  height: 24px;
}

.ln-empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.ln-empty-copy {
  margin: 0;
  max-width: 270px;
  font-size: 12px;
  color: var(--ln-muted);
  line-height: 1.5;
}

.ln-templates {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 6px;
}

.ln-template-card {
  appearance: none;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 9px 10px;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-fill);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease, transform 140ms var(--ln-ease);
}

.ln-template-card:hover {
  border-color: color-mix(in srgb, var(--ln-primary) 42%, var(--ln-border));
  background: var(--ln-fill-hover);
  transform: translateY(-1px);
}

.ln-template-card strong {
  font-size: 12px;
  font-weight: 650;
  color: var(--ln-text);
}

.ln-template-card span {
  font-size: 10.5px;
  color: var(--ln-dim);
  line-height: 1.35;
}

/* ── Focused Editor View ── */

.ln-editor {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius-lg);
  background:
    radial-gradient(ellipse 95% 28% at 50% 0%, color-mix(in srgb, var(--ln-note-accent) 11%, transparent), transparent 72%),
    var(--ln-surface);
  overflow: hidden;
  animation: ln-fade-in 170ms var(--ln-ease);
}

.ln-editor-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 9px;
  border-bottom: 1px solid var(--ln-border);
  background: color-mix(in srgb, var(--ln-surface) 80%, transparent);
}

.ln-editor-top-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.ln-back-btn {
  padding: 0 8px 0 5px;
  gap: 3px;
}

.ln-save-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--ln-dim);
  white-space: nowrap;
}

.ln-save-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ln-success);
  transition: background 180ms ease;
}

.ln-save-pill[data-state="saving"] .ln-save-dot,
.ln-save-pill[data-state="dirty"] .ln-save-dot {
  background: var(--ln-note-accent);
  animation: ln-pulse 1.2s ease-in-out infinite;
}

.ln-save-pill[data-state="error"] .ln-save-dot {
  background: var(--ln-danger);
}

.ln-editor-top-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.ln-mode-switch {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--ln-border);
  border-radius: 7px;
  background: var(--ln-fill);
}

.ln-mode-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--ln-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}

.ln-mode-btn .ln-icon {
  width: 12px;
  height: 12px;
}

.ln-mode-btn:hover {
  color: var(--ln-text);
}

.ln-mode-btn.is-active {
  color: var(--ln-text);
  background: var(--ln-hover);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

/* Title & Meta Ribbon */

.ln-editor-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 13px 14px 10px;
}

.ln-title-input {
  width: 100%;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--ln-text);
  font-size: 19px;
  font-weight: 720;
  letter-spacing: -0.025em;
  line-height: 1.25;
}

.ln-title-input::placeholder {
  color: var(--ln-dim);
  font-weight: 600;
}

.ln-title-input:focus {
  outline: none;
}

.ln-meta-ribbon {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ln-tags-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}

.ln-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 21px;
  padding: 0 4px 0 7px;
  border: 1px solid color-mix(in srgb, var(--ln-note-accent) 26%, var(--ln-border));
  border-radius: 999px;
  background: color-mix(in srgb, var(--ln-note-accent) 10%, var(--ln-fill));
  color: var(--ln-text);
  font-size: 11px;
  font-weight: 550;
}

.ln-tag-chip button {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ln-dim);
  cursor: pointer;
  font-size: 12px;
  line-height: 1;
}

.ln-tag-chip button:hover {
  color: var(--ln-danger);
  background: color-mix(in srgb, var(--ln-danger) 14%, transparent);
}

.ln-tag-input {
  width: 78px;
  min-width: 64px;
  height: 21px;
  padding: 0 7px;
  border: 1px dashed var(--ln-border);
  border-radius: 999px;
  background: transparent;
  color: var(--ln-text);
  font-size: 11px;
  transition: width 160ms var(--ln-ease), border-color 140ms ease, background 140ms ease;
}

.ln-tag-input::placeholder {
  color: var(--ln-dim);
}

.ln-tag-input:focus {
  outline: none;
  width: 114px;
  border-style: solid;
  border-color: color-mix(in srgb, var(--ln-note-accent) 50%, var(--ln-border));
  background: var(--ln-input-bg);
}

/* Formatting Toolbar */

.ln-format-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 5px 10px;
  border-top: 1px solid var(--ln-border);
  border-bottom: 1px solid var(--ln-border);
  background: var(--ln-fill);
  overflow-x: auto;
  scrollbar-width: none;
}

.ln-format-bar::-webkit-scrollbar {
  display: none;
}

.ln-fmt-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 26px;
  flex: 0 0 auto;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--ln-muted);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.ln-fmt-btn .ln-icon {
  width: 14px;
  height: 14px;
}

.ln-fmt-btn:hover {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
  border-color: var(--ln-border);
}

.ln-fmt-sep {
  width: 1px;
  height: 15px;
  margin: 0 4px;
  background: var(--ln-border);
  flex: 0 0 auto;
}

/* Writing Canvas */

.ln-editor-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}

.ln-textarea {
  flex: 1 1 0;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 13px 15px 28px;
  border: 0;
  resize: none;
  overflow-y: auto;
  background: transparent;
  color: var(--ln-text);
  font-size: 13.5px;
  line-height: 1.68;
  tab-size: 2;
  caret-color: var(--ln-note-accent);
}

.ln-textarea::placeholder {
  color: var(--ln-dim);
}

.ln-textarea:focus {
  outline: none;
}

.ln-root[data-font="sans"] .ln-textarea,
.ln-root[data-font="sans"] .ln-preview {
  font-family: var(--ln-font-sans);
}

.ln-root[data-font="serif"] .ln-textarea,
.ln-root[data-font="serif"] .ln-preview {
  font-family: var(--ln-font-serif);
  font-size: 14.5px;
  line-height: 1.72;
}

.ln-root[data-font="mono"] .ln-textarea,
.ln-root[data-font="mono"] .ln-preview {
  font-family: var(--ln-font-mono);
  font-size: 12.5px;
  line-height: 1.65;
}

/* Rendered Markdown Preview */

.ln-preview {
  flex: 1 1 0;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  padding: 13px 15px 28px;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--ln-text);
  overflow-wrap: anywhere;
}

.ln-preview > :first-child { margin-top: 0; }
.ln-preview > :last-child { margin-bottom: 0; }

.ln-preview h1,
.ln-preview h2,
.ln-preview h3,
.ln-preview h4 {
  margin: 1.15em 0 0.45em;
  font-family: var(--ln-font-sans);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.ln-preview h1 { font-size: 18px; }
.ln-preview h2 { font-size: 15.5px; padding-bottom: 4px; border-bottom: 1px solid var(--ln-border); }
.ln-preview h3 { font-size: 14px; color: var(--ln-note-accent); }
.ln-preview h4 { font-size: 13px; color: var(--ln-muted); }

.ln-preview p {
  margin: 0 0 0.8em;
}

.ln-preview strong { font-weight: 700; }
.ln-preview del { color: var(--ln-dim); }

.ln-preview a {
  color: var(--ln-note-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.ln-preview code {
  padding: 1px 5px;
  border: 1px solid var(--ln-border);
  border-radius: 5px;
  background: var(--ln-fill);
  font-family: var(--ln-font-mono);
  font-size: 0.88em;
}

.ln-preview blockquote {
  margin: 0.8em 0;
  padding: 6px 12px;
  border-left: 3px solid color-mix(in srgb, var(--ln-note-accent) 65%, var(--ln-border));
  border-radius: 0 var(--ln-radius-sm) var(--ln-radius-sm) 0;
  background: color-mix(in srgb, var(--ln-note-accent) 6%, var(--ln-fill));
  color: var(--ln-muted);
}

.ln-preview hr {
  margin: 1.2em 0;
  border: 0;
  border-top: 1px solid var(--ln-border);
}

.ln-preview ul,
.ln-preview ol {
  margin: 0 0 0.95em;
  padding-left: 20px;
}

.ln-preview ul:not(.ln-md-task-list) {
  list-style-type: disc;
  list-style-position: outside;
}

.ln-preview ol {
  list-style-type: decimal;
  list-style-position: outside;
}

.ln-preview li {
  margin: 0.35em 0;
}

.ln-preview li::marker {
  color: var(--ln-note-accent);
}

.ln-md-spacer {
  height: 0.9em;
}

.ln-preview ul.ln-md-task-list {
  list-style: none;
  padding-left: 0;
}

.ln-md-task {
  margin: 0.35em 0;
}

.ln-md-task-label {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}

.ln-md-checkbox {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.ln-md-checkbox-box {
  position: relative;
  width: 16px;
  height: 16px;
  margin-top: 3px;
  flex: 0 0 auto;
  border: 1.5px solid var(--ln-border-hover);
  border-radius: 4.5px;
  background: var(--ln-input-bg);
  transition: background 140ms ease, border-color 140ms ease, transform 140ms var(--ln-ease);
}

.ln-md-checkbox:checked + .ln-md-checkbox-box {
  border-color: var(--ln-note-accent);
  background: var(--ln-note-accent);
}

.ln-md-checkbox:checked + .ln-md-checkbox-box::after {
  content: "";
  position: absolute;
  left: 4px;
  top: 1px;
  width: 5px;
  height: 9px;
  border-right: 2px solid #fff;
  border-bottom: 2px solid #fff;
  transform: rotate(42deg);
}

.ln-md-checkbox:focus-visible + .ln-md-checkbox-box {
  outline: 2px solid var(--ln-note-accent);
  outline-offset: 2px;
}

.ln-md-task.is-done .ln-md-task-text {
  color: var(--ln-dim);
  text-decoration: line-through;
}

.ln-md-codewrap {
  margin: 0.85em 0;
  border: 1px solid var(--ln-border);
  border-radius: var(--ln-radius);
  background: var(--ln-input-bg);
  overflow: hidden;
}

.ln-md-codehead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 10px;
  border-bottom: 1px solid var(--ln-border);
  background: var(--ln-fill);
}

.ln-md-codelang {
  font-family: var(--ln-font-mono);
  font-size: 10.5px;
  color: var(--ln-dim);
  text-transform: lowercase;
}

.ln-md-codecopy {
  appearance: none;
  padding: 2px 7px;
  border: 1px solid var(--ln-border);
  border-radius: 4px;
  background: transparent;
  color: var(--ln-muted);
  font-size: 10.5px;
  cursor: pointer;
}

.ln-md-codecopy:hover {
  color: var(--ln-text);
  background: var(--ln-fill-hover);
}

.ln-md-codewrap pre {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
}

.ln-md-codewrap pre code {
  border: 0;
  padding: 0;
  background: transparent;
  font-size: 12px;
  line-height: 1.55;
}

.ln-md-empty {
  color: var(--ln-dim);
  font-style: italic;
}

/* Editor Footer */

.ln-editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 12px;
  border-top: 1px solid var(--ln-border);
  background: var(--ln-fill);
  color: var(--ln-dim);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.ln-footer-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ln-footer-sep {
  opacity: 0.4;
}

/* ── Container Query Adaptations ── */

@container notepad (max-width: 340px) {
  .ln-templates {
    grid-template-columns: 1fr;
  }

  .ln-mode-btn span:not(.ln-icon) {
    display: none;
  }

  .ln-save-text {
    display: none;
  }
}

/* ── Motion ── */

@keyframes ln-fade-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes ln-slide-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes ln-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.82); }
}

@media (prefers-reduced-motion: reduce) {
  .ln-root *, .ln-library, .ln-editor, .ln-banner {
    animation: none !important;
    transition: none !important;
  }
}
`;
