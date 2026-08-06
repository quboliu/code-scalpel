/**
 * Obsidian‑style "Live Preview" for CodeMirror 6 — an original implementation
 * built only on the MIT‑licensed CodeMirror 6 and KaTeX. No Obsidian (or other
 * GPL) source or assets were used; this only re‑creates the *interaction
 * pattern* of rendering markdown inline while restoring raw syntax on the
 * caret's line.
 *
 * Usage — append to a markdown editor's extensions only while in Live mode:
 *
 *   import { livePreview } from '@/lib/editor/livePreview'
 *
 *   const state = EditorState.create({
 *     doc,
 *     extensions: [markdown(), history(), myTheme, livePreview()],
 *   })
 *
 * In Source mode, simply leave `livePreview()` out. The extension is designed
 * to stack on top of an existing markdown `EditorState` and work on its own.
 *
 * What it does:
 *   • walks `syntaxTree` over the viewport and decorates per Lezer node type;
 *   • renders block widgets (tables, `$$` math) from a StateField, since CM6
 *     forbids block decorations from view plugins;
 *   • reveals raw source on any line that intersects the selection.
 *
 * Note on KaTeX styling: math is rendered with `katex.renderToString`. For the
 * glyphs to be fully styled, the host app should make KaTeX's stylesheet
 * available once (e.g. `import 'katex/dist/katex.min.css'` in the root layout).
 * This module deliberately does not import global CSS.
 */
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { livePreviewPlugin } from './core'
import { livePreviewBlockField } from './blockField'
import { livePreviewTheme } from './theme'

/** Cmd/Ctrl‑click a rendered link (or bare/auto URL) to open it in a new tab. */
const openLinks = EditorView.domEventHandlers({
  mousedown(event, _view) {
    if (!(event.metaKey || event.ctrlKey)) return false
    const target = event.target as HTMLElement | null
    const el = target?.closest('[data-href]') as HTMLElement | null
    const href = el?.getAttribute('data-href')
    if (href && /^https?:\/\//.test(href)) {
      window.open(href, '_blank', 'noopener,noreferrer')
      event.preventDefault()
      return true
    }
    return false
  },
})

/**
 * The Live Preview extension. Order: block field first (so block widgets are
 * known before the viewport is measured), then the inline view plugin, link
 * handler, and theme.
 */
export function livePreview(): Extension {
  return [livePreviewBlockField, livePreviewPlugin, openLinks, livePreviewTheme]
}
