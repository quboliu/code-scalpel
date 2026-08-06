/**
 * The decoration engine.
 *
 * A ViewPlugin builds the inline/line/mark/inline‑widget decorations over the
 * *visible ranges only*, rebuilding whenever the document, selection, or
 * viewport changes. (Block widgets — tables and `$$` blocks — cannot be
 * produced from a plugin in CodeMirror 6, so they live in `blockField.ts`.)
 */
import { syntaxTree } from '@codemirror/language'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view'
import { LPBuilder } from './context'
import { runInline, treeHandlers } from './handlers'

class LivePreviewEngine {
  decorations: DecorationSet

  constructor(view: EditorView) {
    this.decorations = build(view)
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.selectionSet || update.viewportChanged) {
      this.decorations = build(update.view)
    }
  }
}

function build(view: EditorView): DecorationSet {
  const ctx = new LPBuilder(view)
  const tree = syntaxTree(view.state)

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const handler = treeHandlers[node.name]
        if (handler) handler(node, ctx)
      },
    })
  }

  // Regex pass for non‑standard inline syntax (respects protected ranges).
  runInline(ctx)

  return ctx.finish()
}

export const livePreviewPlugin = ViewPlugin.fromClass(LivePreviewEngine, {
  decorations: (engine) => engine.decorations,
})

/** Empty fallback so other modules can reference a typed empty set if needed. */
export const NO_DECORATIONS: DecorationSet = Decoration.none
