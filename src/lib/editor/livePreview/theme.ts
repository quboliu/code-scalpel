/**
 * Live Preview theme — all visual styling lives here (never in globals.css).
 *
 * Palette rides on the same --hf-md-* tokens as `.hf-markdown` (app/globals.css,
 * ported from code-scalpel's Codesets Profile page): warm Notion-ish
 * ink for headings/strong, blue for links, a gold accent for tags — so Live
 * mode matches 阅读 mode pixel-for-pixel. `baseTheme` ships both light and
 * `&dark` variants so it adapts to whichever mode the host editor runs in.
 */
import { EditorView } from '@codemirror/view'

export const livePreviewTheme = EditorView.baseTheme({
  /* ───────── headings ─────────
   * IMPORTANT: font-SIZE is owned solely by the shared markdownHighlight
   * (docTheme.ts, Lezer `heading1..6` tags), which is what 源码 mode uses too.
   * These are LINE decorations sitting OUTSIDE the sized text token, so any
   * font-size here would multiply with the token's em (2.1em × 2.1em ≈ 4.4em)
   * and blow 阅读/源码 parity — the exact "Live headings are 2× too big" bug.
   * Keep only line-level chrome (line-height) here; weight/colour also come
   * from markdownHighlight and are left off to avoid implying ownership. */
  '.cm-lp-h': { lineHeight: '1.3' },

  /* ───────── inline emphasis ───────── */
  '.cm-lp-strong': { fontWeight: '600', color: 'var(--hf-md-heading)' },
  '.cm-lp-em': { fontStyle: 'italic' },
  '.cm-lp-strike': { textDecoration: 'line-through', textDecorationColor: 'var(--hf-md-faint)' },
  '.cm-lp-mark': {
    backgroundColor: 'var(--hf-md-highlight)',
    color: 'inherit',
    borderRadius: '3px',
    padding: '0 2px',
  },

  /* ───────── inline code ─────────
   * font-size/family owned by markdownHighlight's `monospace` tag (0.86em),
   * shared with 源码 mode — setting it here too would compound to 0.74em. */
  '.cm-lp-code': {
    backgroundColor: 'var(--hf-md-inline-code-bg)',
    color: 'var(--hf-md-inline-code-text)',
    borderRadius: '4px',
    padding: '0.05em 0.34em',
    border: '1px solid transparent',
  },

  /* ───────── fenced code ─────────
   * font-size owned by markdownHighlight's `monospace` tag (0.86em, shared with
   * 源码 mode); setting it here too compounds to 0.79em. Line owns only bg/border. */
  '.cm-lp-cb': {
    backgroundColor: 'var(--hf-md-code)',
    fontFamily: 'var(--md-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)',
    borderLeft: '1px solid var(--hf-md-border-soft)',
    borderRight: '1px solid var(--hf-md-border-soft)',
  },
  '.cm-lp-cb-first': {
    borderTop: '1px solid var(--hf-md-border-soft)',
    borderTopLeftRadius: '8px',
    borderTopRightRadius: '8px',
    paddingTop: '2px',
  },
  '.cm-lp-cb-last': {
    borderBottom: '1px solid var(--hf-md-border-soft)',
    borderBottomLeftRadius: '8px',
    borderBottomRightRadius: '8px',
    paddingBottom: '2px',
  },
  '.cm-lp-cb-lang': {
    display: 'inline-block',
    fontFamily: 'var(--md-sans, ui-sans-serif, system-ui, sans-serif)',
    fontSize: '0.7rem',
    fontWeight: '600',
    letterSpacing: '0.03em',
    textTransform: 'uppercase',
    color: 'var(--hf-md-faint)',
    backgroundColor: 'var(--hf-md-border-soft)',
    borderRadius: '5px',
    padding: '0 6px',
  },

  /* ───────── links / tags / footnotes ───────── */
  '.cm-lp-link': { color: 'var(--hf-md-link)', textDecoration: 'none', cursor: 'pointer' },
  '.cm-lp-link:hover': { color: 'var(--hf-md-link-hover)', textDecoration: 'underline' },
  '.cm-lp-wikilink': { color: 'var(--hf-md-link)', cursor: 'pointer' },
  '.cm-lp-wikilink:hover': { color: 'var(--hf-md-link-hover)', textDecoration: 'underline' },
  '.cm-lp-tag': {
    color: 'var(--hf-md-accent-strong)',
    backgroundColor: 'color-mix(in srgb, var(--hf-md-accent) 14%, transparent)',
    border: '1px solid color-mix(in srgb, var(--hf-md-accent) 38%, transparent)',
    borderRadius: '9999px',
    padding: '0 7px',
    fontSize: '0.86em',
    fontWeight: '600',
  },
  '.cm-lp-footnote': { color: 'var(--hf-md-link)', fontSize: '0.8em', verticalAlign: 'super' },
  '.cm-lp-comment': { color: 'var(--hf-md-faint)', fontStyle: 'italic', opacity: '0.7' },

  /* ───────── lists / tasks ───────── */
  '.cm-lp-bullet': { color: 'var(--hf-md-faint)', fontWeight: '700' },
  '.cm-lp-checkbox': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '15px',
    height: '15px',
    verticalAlign: '-2px',
    marginRight: '4px',
    border: '1.5px solid var(--hf-md-border)',
    borderRadius: '4px',
    color: '#fff',
    cursor: 'pointer',
    transition: 'background-color 80ms, border-color 80ms',
  },
  '.cm-lp-checkbox-on': { backgroundColor: 'var(--hf-md-link)', borderColor: 'var(--hf-md-link)' },
  '.cm-lp-task-done': { color: 'var(--hf-md-muted)', textDecoration: 'line-through' },

  /* ───────── blockquote ───────── */
  '.cm-lp-quote': {
    borderLeft: '3px solid var(--hf-md-heading)',
    paddingLeft: '0.85em',
    color: 'var(--hf-md-text)',
    fontStyle: 'normal',
  },

  /* ───────── callouts ───────── */
  '.cm-lp-callout': { borderLeft: '3px solid', paddingLeft: '0.85em' },
  '.cm-lp-callout-title': { display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '650' },
  '.cm-lp-callout-icon': { display: 'inline-flex', verticalAlign: '-3px' },
  '.cm-lp-callout-note': { borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.06)' },
  '.cm-lp-callout-note .cm-lp-callout-title': { color: '#2563eb' },
  '.cm-lp-callout-info': { borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,0.06)' },
  '.cm-lp-callout-info .cm-lp-callout-title': { color: '#0891b2' },
  '.cm-lp-callout-tip': { borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.06)' },
  '.cm-lp-callout-tip .cm-lp-callout-title': { color: '#059669' },
  '.cm-lp-callout-success': { borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,0.06)' },
  '.cm-lp-callout-success .cm-lp-callout-title': { color: '#16a34a' },
  '.cm-lp-callout-warning': { borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.07)' },
  '.cm-lp-callout-warning .cm-lp-callout-title': { color: '#d97706' },
  '.cm-lp-callout-danger': { borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.06)' },
  '.cm-lp-callout-danger .cm-lp-callout-title': { color: '#dc2626' },

  /* ───────── horizontal rule ───────── */
  '.cm-lp-hr': {
    display: 'inline-block',
    width: '100%',
    verticalAlign: 'middle',
    borderTop: '1px solid var(--hf-md-border)',
  },

  /* ───────── images ───────── */
  '.cm-lp-img': { maxWidth: '100%', height: 'auto', borderRadius: '8px', verticalAlign: 'top' },

  /* ───────── math ───────── */
  '.cm-lp-math-inline': { display: 'inline-block' },
  '.cm-lp-math-block': { display: 'block', textAlign: 'center', padding: '0.4em 0' },
  '.cm-lp-math-error': { color: '#dc2626', fontFamily: 'ui-monospace, monospace' },

  /* ───────── tables ───────── */
  '.cm-lp-table': {
    borderCollapse: 'collapse',
    margin: '0.3em 0',
    fontSize: '0.92em',
    width: 'auto',
  },
  '.cm-lp-table th, .cm-lp-table td': {
    border: '1px solid var(--hf-md-border)',
    padding: '5px 11px',
    textAlign: 'left',
  },
  '.cm-lp-table th': { backgroundColor: 'var(--hf-md-code)', fontWeight: '600', color: 'var(--hf-md-heading)' },
  '.cm-lp-table code': {
    fontFamily: 'var(--md-mono, ui-monospace, monospace)',
    backgroundColor: 'var(--hf-md-inline-code-bg)',
    color: 'var(--hf-md-inline-code-text)',
    borderRadius: '4px',
    padding: '0 4px',
  },

  /* ════════════════════ dark mode ════════════════════
     Most rules above ride on --hf-md-* vars, which already flip under `.dark`
     (app/globals.css) — no override needed here. Callouts and the math-error
     colour stay hardcoded (not part of the ported palette), so they're the
     only things this block still touches. */
  '&dark .cm-lp-checkbox': { color: '#111827' },
})
