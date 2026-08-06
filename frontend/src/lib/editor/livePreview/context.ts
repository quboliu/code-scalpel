/**
 * Build context shared by every Live Preview handler.
 *
 * A `LPBuilder` is created fresh for each decoration rebuild. Handlers push
 * decoration ranges into it; at the end `finish()` produces a sorted
 * `DecorationSet`. Keeping the collection here (instead of in each handler)
 * lets us centralise the two rules that make "Live Preview" feel right:
 *
 *   1. Styling marks are always applied.
 *   2. Anything that *hides syntax* or *replaces content with a widget* is
 *      suppressed on lines that intersect the selection — so the caret line
 *      (and any selected block) falls back to raw markdown source.
 *
 * Original implementation — no third‑party editor source was copied.
 */
import type { EditorState, Range } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { Decoration, type DecorationSet } from '@codemirror/view'

/** A zero‑width "hide" decoration, reused for every collapsed syntax marker. */
const HIDDEN = Decoration.replace({})

/**
 * True when `[from, to]` shares a line with any selection range, meaning the
 * region should reveal its raw source. Block elements pass their full span so
 * the whole block reverts to source when the caret sits anywhere inside it.
 */
export function isActiveRange(state: EditorState, from: number, to: number): boolean {
  const doc = state.doc
  const lineStart = doc.lineAt(Math.max(0, Math.min(from, doc.length))).from
  const lineEnd = doc.lineAt(Math.max(0, Math.min(to, doc.length))).to
  for (const r of state.selection.ranges) {
    if (r.from <= lineEnd && r.to >= lineStart) return true
  }
  return false
}

export class LPBuilder {
  readonly view: EditorView
  readonly state: EditorState
  private readonly items: Range<Decoration>[] = []
  /** Ranges the regex pass must not touch (code spans, links, images, …). */
  private readonly protectedRanges: Array<[number, number]> = []

  constructor(view: EditorView) {
    this.view = view
    this.state = view.state
  }

  isActive(from: number, to: number): boolean {
    return isActiveRange(this.state, from, to)
  }

  text(from: number, to: number): string {
    return this.state.doc.sliceString(from, to)
  }

  /** Add a mark/replace/widget range decoration directly. */
  add(from: number, to: number, deco: Decoration): void {
    if (to >= from) this.items.push(deco.range(from, to))
  }

  /** Add a line decoration (snaps to the given line‑start position). */
  addLine(pos: number, deco: Decoration): void {
    this.items.push(deco.range(pos))
  }

  /** Add a styling mark. No active‑line gating — styling always applies. */
  mark(from: number, to: number, cls: string, attributes?: Record<string, string>): void {
    if (to > from) this.items.push(Decoration.mark({ class: cls, attributes }).range(from, to))
  }

  /** Hide a syntax marker, unless the line is active (then show source). */
  hide(from: number, to: number, active = this.isActive(from, to)): void {
    if (!active && to > from) this.items.push(HIDDEN.range(from, to))
  }

  /** Replace a region with a widget, unless the line/block is active. */
  replace(from: number, to: number, deco: Decoration, active = this.isActive(from, to)): void {
    if (!active && to > from) this.items.push(deco.range(from, to))
  }

  protect(from: number, to: number): void {
    this.protectedRanges.push([from, to])
  }

  isProtected(from: number, to: number): boolean {
    for (const [a, b] of this.protectedRanges) {
      if (from < b && to > a) return true
    }
    return false
  }

  finish(): DecorationSet {
    // `true` => let CodeMirror sort the (possibly out‑of‑order) ranges for us.
    return Decoration.set(this.items, true)
  }
}
