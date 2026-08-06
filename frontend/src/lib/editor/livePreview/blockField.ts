/**
 * Block‑level decorations: real `<table>`s and display `$$ … $$` math.
 *
 * These replace content *across line breaks* / are block widgets, which
 * CodeMirror 6 forbids from a ViewPlugin — so they are produced here, in a
 * StateField. The field scans whole lines (block constructs are line‑oriented
 * and comparatively rare), skipping fenced‑code regions, and reverts a block
 * to source whenever the selection touches it.
 *
 * Detection is regex‑based and independent of any GFM sub‑extension, so tables
 * render whether or not the host enabled `@codemirror/lang-markdown`'s GFM.
 */
import {
  type EditorState,
  type Range,
  StateField,
  type Text,
} from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view'
import { isActiveRange } from './context'
import { MathWidget, TableWidget, type TableAlign } from './widgets'

const FENCE_RE = /^\s*(`{3,}|~{3,})/
const DELIM_ROW = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/

/** Line numbers that sit inside a fenced code block (so we skip them). */
function fencedLines(doc: Text): Set<number> {
  const inside = new Set<number>()
  let open = false
  for (let i = 1; i <= doc.lines; i++) {
    const t = doc.line(i).text
    if (FENCE_RE.test(t)) {
      inside.add(i)
      open = !open
      continue
    }
    if (open) inside.add(i)
  }
  return inside
}

function splitRow(text: string): string[] {
  let s = text.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map((c) => c.trim())
}

function parseAligns(text: string): TableAlign[] {
  return splitRow(text).map((c) => {
    const left = c.startsWith(':')
    const right = c.endsWith(':')
    if (left && right) return 'center'
    if (right) return 'right'
    if (left) return 'left'
    return null
  })
}

function buildBlocks(state: EditorState): DecorationSet {
  const doc = state.doc
  const items: Range<Decoration>[] = []
  const inCode = fencedLines(doc)

  let n = 1
  while (n <= doc.lines) {
    if (inCode.has(n)) {
      n++
      continue
    }
    const line = doc.line(n)
    const text = line.text

    // ── display math fence: a line that is exactly `$$` ──
    if (text.trim() === '$$') {
      let m = n + 1
      while (m <= doc.lines && doc.line(m).text.trim() !== '$$') m++
      if (m <= doc.lines) {
        const endLine = doc.line(m)
        if (!isActiveRange(state, line.from, endLine.to)) {
          const tex = doc.sliceString(line.to, endLine.from).trim()
          items.push(
            Decoration.replace({
              widget: new MathWidget(tex, true),
              block: true,
            }).range(line.from, endLine.to),
          )
        }
        n = m + 1
        continue
      }
    }

    // ── GFM table: header row + delimiter row + body rows ──
    if (text.includes('|') && n + 1 <= doc.lines && DELIM_ROW.test(doc.line(n + 1).text)) {
      let end = n + 1
      let k = n + 2
      while (k <= doc.lines) {
        const t = doc.line(k).text
        if (t.trim() === '' || !t.includes('|') || inCode.has(k)) break
        end = k
        k++
      }
      const from = line.from
      const to = doc.line(end).to
      if (!isActiveRange(state, from, to)) {
        const header = splitRow(text)
        const aligns = parseAligns(doc.line(n + 1).text)
        const body: string[][] = []
        for (let r = n + 2; r <= end; r++) body.push(splitRow(doc.line(r).text))
        items.push(
          Decoration.replace({
            widget: new TableWidget(header, aligns, body),
            block: true,
          }).range(from, to),
        )
      }
      n = end + 1
      continue
    }

    n++
  }

  return Decoration.set(items, true)
}

export const livePreviewBlockField = StateField.define<DecorationSet>({
  create: (state) => buildBlocks(state),
  update(value, tr) {
    if (tr.docChanged || tr.selection) return buildBlocks(tr.state)
    return value
  },
  provide: (f) => EditorView.decorations.from(f),
})
