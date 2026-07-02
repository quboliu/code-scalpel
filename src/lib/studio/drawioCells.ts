export type DrawioCellKind = 'vertex' | 'edge' | 'group' | 'other'

export type DrawioCell = {
  label: string
  kind: DrawioCellKind
}

type RawCell = {
  id: string
  value: string
  style: string
  vertex: boolean
  edge: boolean
  parent: string
}

function stripHtmlLabel(value: string): string {
  if (!value.trim()) return ''
  const tagSpaced = value.replace(/<[^>]*>/g, ' ')
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea')
    textarea.innerHTML = tagSpaced
    return textarea.value.replace(/\s+/g, ' ').trim()
  }
  if (typeof DOMParser === 'undefined') return tagSpaced.replace(/\s+/g, ' ').trim()

  const doc = new DOMParser().parseFromString(tagSpaced, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

function classifyCell(cell: RawCell, childCounts: Map<string, number>): DrawioCellKind {
  const style = cell.style.toLowerCase()
  const hasChildren = (childCounts.get(cell.id) ?? 0) > 0
  const styleLooksGroup = style.includes('group') || style.includes('swimlane')

  if (cell.edge) return 'edge'
  if (cell.vertex && (styleLooksGroup || hasChildren)) return 'group'
  if (cell.vertex) return 'vertex'
  return 'other'
}

export function parseDrawioCells(mxXml: string): Map<string, DrawioCell> {
  const cells = new Map<string, DrawioCell>()
  if (!mxXml.trim() || typeof DOMParser === 'undefined') return cells

  const doc = new DOMParser().parseFromString(mxXml, 'application/xml')
  if (doc.querySelector('parsererror')) return cells

  const rawCells: RawCell[] = Array.from(doc.getElementsByTagName('mxCell')).map((el) => ({
    id: (el.getAttribute('id') || '').trim(),
    value: el.getAttribute('value') || '',
    style: el.getAttribute('style') || '',
    vertex: el.getAttribute('vertex') === '1',
    edge: el.getAttribute('edge') === '1',
    parent: (el.getAttribute('parent') || '').trim(),
  }))

  const childCounts = new Map<string, number>()
  rawCells.forEach((cell) => {
    if (!cell.parent) return
    childCounts.set(cell.parent, (childCounts.get(cell.parent) ?? 0) + 1)
  })

  rawCells.forEach((cell) => {
    if (!cell.id || cell.id === '0' || cell.id === '1') return
    cells.set(cell.id, {
      label: stripHtmlLabel(cell.value),
      kind: classifyCell(cell, childCounts),
    })
  })

  return cells
}
