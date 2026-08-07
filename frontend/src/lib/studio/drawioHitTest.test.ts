import { describe, expect, it } from 'vitest'

import { parseDrawioCells } from './drawioCells'
import { resolveDrawioTargets } from './drawioHitTest'

function syntheticSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg">
    <g data-cell-id="opt"></g>
    <g data-cell-id="pln"></g>
    <g data-cell-id="exe"></g>
    <g data-cell-id="e-opt-pln"></g>
    <g data-cell-id="e-pln-exe"></g>
  </svg>`
}

function syntheticDrawioXml() {
  return `<mxfile><diagram><mxGraphModel><root>
    <mxCell id="0" />
    <mxCell id="1" parent="0" />
    <mxCell id="opt" vertex="1" parent="1"><mxGeometry x="0" y="0" width="140" height="70" as="geometry" /></mxCell>
    <mxCell id="pln" vertex="1" parent="1"><mxGeometry x="200" y="0" width="140" height="70" as="geometry" /></mxCell>
    <mxCell id="exe" vertex="1" parent="1"><mxGeometry x="400" y="0" width="140" height="70" as="geometry" /></mxCell>
    <mxCell id="e-opt-pln" edge="1" parent="1" source="opt" target="pln"><mxGeometry relative="1" as="geometry" /></mxCell>
    <mxCell id="e-pln-exe" edge="1" parent="1" source="pln" target="exe"><mxGeometry relative="1" as="geometry" /></mxCell>
  </root></mxGraphModel></diagram></mxfile>`
}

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
    svgLayer.innerHTML = syntheticSvg()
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
      parseDrawioCells(syntheticDrawioXml()),
    )

    expect(targets).toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1 }])
  })
})
