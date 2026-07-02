import { describe, expect, it, vi } from 'vitest'

import {
  parseExcalidrawScene,
  sceneForExcalidrawUpdate,
  shouldScrollToInitialExcalidrawContent,
} from './excalidrawScene'

describe('Excalidraw scene protocol helpers', () => {
  it('converts skeleton elements without regenerating ids', () => {
    const sourceElements = [
      { id: 'n1', type: 'rectangle', x: 0, y: 0, width: 120, height: 60, label: { text: 'Start' } },
      { id: 'n2', type: 'rectangle', x: 220, y: 0, width: 120, height: 60, label: { text: 'End' } },
      { id: 'a1', type: 'arrow', x: 0, y: 0, start: { id: 'n1' }, end: { id: 'n2' } },
    ]
    const convertedElements = [{ id: 'n1', type: 'rectangle', seed: 1 }]
    const convert = vi.fn(() => convertedElements)

    const scene = parseExcalidrawScene(
      JSON.stringify({
        type: 'excalidraw',
        elements: sourceElements,
        appState: { collaborators: [], viewBackgroundColor: '#ffffff' },
      }),
      convert as any,
    )

    expect(convert).toHaveBeenCalledWith(sourceElements, { regenerateIds: false })
    expect(scene).toEqual({
      elements: convertedElements,
      appState: { viewBackgroundColor: '#ffffff' },
    })
  })

  it('drops viewport fields when preserving the current view on imperative updates', () => {
    const convert = vi.fn((elements) => elements)
    const scene = sceneForExcalidrawUpdate(
      JSON.stringify({
        elements: [{ id: 'n1', type: 'rectangle' }],
        appState: {
          scrollX: 10,
          scrollY: 20,
          zoom: { value: 0.5 },
          width: 800,
          height: 600,
          offsetTop: 1,
          offsetLeft: 2,
          viewBackgroundColor: '#fff',
        },
      }),
      true,
      convert as any,
    )

    expect(scene?.appState).toEqual({ viewBackgroundColor: '#fff' })
  })

  it('keeps viewport fields when loading an external scene identity', () => {
    const convert = vi.fn((elements) => elements)
    const scene = sceneForExcalidrawUpdate(
      JSON.stringify({
        elements: [],
        appState: { scrollX: 10, zoom: { value: 0.5 }, viewBackgroundColor: '#fff' },
      }),
      false,
      convert as any,
    )

    expect(scene?.appState).toEqual({ scrollX: 10, zoom: { value: 0.5 }, viewBackgroundColor: '#fff' })
  })

  it('warns and skips scene application when conversion fails', () => {
    const warn = vi.fn()
    const convert = vi.fn(() => {
      throw new Error('missing binding target')
    })

    const scene = parseExcalidrawScene(
      JSON.stringify({ elements: [{ id: 'a1', type: 'arrow' }], appState: {} }),
      convert as any,
      warn,
    )

    expect(scene).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Failed to convert Excalidraw skeleton scene'),
      expect.any(Error),
    )
  })

  it('only auto-scrolls when real content appears from an empty scene', () => {
    expect(shouldScrollToInitialExcalidrawContent(0, 5)).toBe(true)
    expect(shouldScrollToInitialExcalidrawContent(5, 6)).toBe(false)
    expect(shouldScrollToInitialExcalidrawContent(5, 0)).toBe(false)
    expect(shouldScrollToInitialExcalidrawContent(0, 0)).toBe(false)
  })
})
