import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { parseDrawioCells } from './drawioCells'
import { resolveDrawioTargets } from './drawioHitTest'

const fixtureSvg = readFileSync(join(process.cwd(), 'src/lib/studio/__fixtures__/drawio-hit-layer.svg'), 'utf8')
const fixtureMxXml = readFileSync(join(process.cwd(), 'src/lib/studio/__fixtures__/drawio-hit-layer.drawio'), 'utf8')

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect
}

function mockRect(el: Element, value: DOMRect) {
  Object.defineProperty(el, 'getBoundingClientRect', {
    value: () => value,
    configurable: true,
  })
}

describe('resolveDrawioTargets', () => {
  it('hits only opt when marquee covers the Optimizer cell in a real drawio-exported SVG fixture', () => {
    const overlay = document.createElement('div')
    const svgLayer = document.createElement('div')
    svgLayer.innerHTML = fixtureSvg
    document.body.append(overlay, svgLayer)

    mockRect(overlay, rect(10, 20, 542, 72))
    mockRect(svgLayer.querySelector('[data-cell-id="opt"]')!, rect(10, 20, 140, 70))
    mockRect(svgLayer.querySelector('[data-cell-id="pln"]')!, rect(210, 20, 140, 70))
    mockRect(svgLayer.querySelector('[data-cell-id="exe"]')!, rect(410, 20, 140, 70))
    mockRect(svgLayer.querySelector('[data-cell-id="e-opt-pln"]')!, rect(150, 52, 50, 6))
    mockRect(svgLayer.querySelector('[data-cell-id="e-pln-exe"]')!, rect(350, 52, 50, 6))

    const targets = resolveDrawioTargets(
      { kind: 'marquee', x: 0, y: 0, w: 140, h: 70 },
      overlay,
      svgLayer,
      parseDrawioCells(fixtureMxXml),
    )

    expect(targets).toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1 }])
  })
})
