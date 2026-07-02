import { describe, expect, it } from 'vitest'

import { resolveExcalidrawTargets, viewportPointToExcalidrawScene } from './excalidrawHit'

const elements = [
  { id: 'rect-1', type: 'rectangle', x: 100, y: 100, width: 120, height: 80 },
  { id: 'text-1', type: 'text', text: 'Roadmap', x: 320, y: 100, width: 100, height: 40 },
  { id: 'arrow-1', type: 'arrow', x: 230, y: 130, width: 70, height: 10 },
]

describe('excalidraw coordinate conversion', () => {
  it('maps overlay viewport points to scene coordinates using scroll and zoom', () => {
    expect(viewportPointToExcalidrawScene({ x: 220, y: 140 }, { scrollX: -10, scrollY: 20, zoom: { value: 2 } })).toEqual({
      x: 120,
      y: 50,
    })
  })
})

describe('resolveExcalidrawTargets', () => {
  it('resolves marquee hits by element coverage', () => {
    const targets = resolveExcalidrawTargets({ kind: 'marquee', x: 100, y: 100, w: 120, h: 80 }, elements, {})

    expect(targets).toEqual([{ cellId: 'rect-1', cellKind: 'rectangle', confidence: 1, label: 'rectangle 120x80' }])
  })

  it('resolves point hits and uses text labels', () => {
    const targets = resolveExcalidrawTargets({ kind: 'point', x: 340, y: 120 }, elements, {})

    expect(targets).toEqual([{ cellId: 'text-1', cellKind: 'text', confidence: 1, label: 'Roadmap' }])
  })

  it('resolves pen samples over an element', () => {
    const targets = resolveExcalidrawTargets(
      {
        kind: 'pen',
        points: [
          { x: 105, y: 105 },
          { x: 130, y: 120 },
          { x: 160, y: 145 },
          { x: 210, y: 170 },
        ],
      },
      elements,
      {},
    )

    expect(targets).toEqual([{ cellId: 'rect-1', cellKind: 'rectangle', confidence: 1, label: 'rectangle 120x80' }])
  })

  it('returns explicitly selected elements with full confidence', () => {
    const targets = resolveExcalidrawTargets({ kind: 'point', x: 1, y: 1 }, elements, { selectedElementIds: { 'text-1': true } })

    expect(targets).toEqual([{ cellId: 'text-1', cellKind: 'text', confidence: 1, label: 'Roadmap' }])
  })
})
