/* Document typography for the Studio Markdown editor (源码 / Live). Overrides the global
   code-editor look (.cm-editor IBM Plex Mono 13px) with the same `.hf-markdown` document
   base used by Reading mode (app/globals.css) — Inter, 16px, line-height 1.66 — scoped to
   this editor instance via CM's generated theme class (so it wins over globals.css).
   Colours use the --hf-md-* CSS vars so light/dark follow the host automatically, and stay
   pixel-identical to what 阅读 mode renders. Code spans stay monospace (handled by the
   markdown highlight + the Live Preview theme). */

import { EditorView } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

export const docTheme = EditorView.theme({
  '&': { backgroundColor: 'transparent' },
  '.cm-content': {
    // Vars come from the .cs-doc-surface.markdown-document-surface wrapper (set by the
    // reader-preference modifier classes), so 小字号/字体/行距 apply to 源码/Live too and
    // heading em-sizes (from markdownHighlight) scale off the same base as 阅读.
    fontFamily: 'var(--cs-markdown-font, var(--md-sans))',
    fontSize: 'var(--cs-markdown-font-size, 16px)',
    lineHeight: 'var(--markdown-document-line-height, 1.66)',
    color: 'var(--hf-md-text)',
    padding: '0',
    caretColor: 'var(--hf-md-link)',
    maxWidth: '100%',
  },
  '.cm-line': { padding: '0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--hf-md-link)', borderLeftWidth: '2px' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'inherit' },
})

/* Source-mode markdown syntax highlight: structure the raw markdown (graded headings,
   emphasis, mono code, dimmed markers) so source mode reads like a document, not flat
   grey text. Relative em sizes ride on the 16px base and match the .hf-markdown h1-h4
   scale (2.1/1.72/1.32/1.12em) exactly, so switching 源码 ↔ 阅读 doesn't jump size. */
const markdownHighlightStyle = HighlightStyle.define([
  { tag: t.heading1, fontSize: '2.1em', fontWeight: '700', lineHeight: '1.18', color: 'var(--hf-md-heading)' },
  { tag: t.heading2, fontSize: '1.72em', fontWeight: '700', lineHeight: '1.22', color: 'var(--hf-md-heading)' },
  { tag: t.heading3, fontSize: '1.32em', fontWeight: '700', lineHeight: '1.28', color: 'var(--hf-md-heading)' },
  { tag: t.heading4, fontSize: '1.12em', fontWeight: '700', lineHeight: '1.35', color: 'var(--hf-md-heading)' },
  { tag: [t.heading5, t.heading6], fontSize: '0.8125em', fontWeight: '600', color: 'var(--hf-md-muted)', textTransform: 'uppercase' },
  { tag: t.strong, fontWeight: '600', color: 'var(--hf-md-heading)' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.link, color: 'var(--hf-md-link)' },
  { tag: t.url, color: 'var(--hf-md-faint)' },
  { tag: t.monospace, fontFamily: 'var(--md-mono)', fontSize: '0.86em', color: 'var(--hf-md-inline-code-text)' },
  { tag: t.quote, color: 'var(--hf-md-text)' },
  { tag: [t.processingInstruction, t.contentSeparator], color: 'var(--hf-md-faint)' },
])

export const markdownHighlight = syntaxHighlighting(markdownHighlightStyle)
