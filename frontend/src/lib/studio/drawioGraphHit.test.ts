import { describe, expect, it } from 'vitest'

import {
  convertOverlayPointToGraph,
  createDrawioGraphHitter,
  graphRectFromMarquee,
  rectIntersectionRatio,
  resolveDrawioTargetsFromSource,
  type DrawioViewState,
} from './drawioGraphHit'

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
  Object.defineProperty(el, 'getBoundingClientRect', { value: () => value, configurable: true })
}

// Two vertices 200 model-units apart on the x-axis, plus an edge between them (with explicit
// waypoints, mirroring what draw.io actually emits for orthogonal-routed edges). Model
// coordinates chosen so that with scale=2/translate=(5,7) the content-space rects land on
// round numbers, making expectations easy to hand-verify.
const xml = `<mxfile><diagram><mxGraphModel><root>
  <mxCell id="0"/>
  <mxCell id="1" parent="0"/>
  <mxCell id="opt" value="Optimizer" style="rounded=1;" vertex="1" parent="1">
    <mxGeometry x="10" y="20" width="100" height="50" as="geometry"/>
  </mxCell>
  <mxCell id="pln" value="Planner" vertex="1" parent="1">
    <mxGeometry x="200" y="20" width="100" height="50" as="geometry"/>
  </mxCell>
  <mxCell id="e-opt-pln" edge="1" parent="1" source="opt" target="pln">
    <mxGeometry relative="1" as="geometry">
      <Array as="points">
        <mxPoint x="110" y="45"/>
        <mxPoint x="200" y="45"/>
      </Array>
    </mxGeometry>
  </mxCell>
</root></mxGraphModel></diagram></mxfile>`

const multiPageXml = `<mxfile>
  <diagram name="Page-1"><mxGraphModel><root>
    <mxCell id="0"/><mxCell id="1" parent="0"/>
    <mxCell id="page-one" value="Page One" vertex="1" parent="1">
      <mxGeometry x="10" y="20" width="100" height="50" as="geometry"/>
    </mxCell>
  </root></mxGraphModel></diagram>
  <diagram name="Page-2"><mxGraphModel><root>
    <mxCell id="0"/><mxCell id="1" parent="0"/>
    <mxCell id="page-two" value="Page Two" vertex="1" parent="1">
      <mxGeometry x="10" y="20" width="100" height="50" as="geometry"/>
    </mxCell>
  </root></mxGraphModel></diagram>
</mxfile>`

function makeDom() {
  const overlay = document.createElement('div')
  const iframe = document.createElement('iframe')
  // overlay and iframe share the same on-page rect (the common case: the annotation overlay
  // sits exactly over the iframe), so overlay->iframe-viewport conversion is an identity — the
  // dedicated "converts overlay coordinates..." test below covers that step in isolation.
  mockRect(overlay, rect(100, 200, 900, 700))
  mockRect(iframe, rect(100, 200, 900, 700))

  const container = document.createElement('div')
  mockRect(container, rect(0, 0, 900, 700))
  Object.defineProperty(container, 'scrollLeft', { value: 0, configurable: true })
  Object.defineProperty(container, 'scrollTop', { value: 0, configurable: true })
  const diagramContainer = document.createElement('div')
  diagramContainer.appendChild(container)
  container.className = 'geDiagramContainer'

  const doc = { querySelector: (sel: string) => (sel === '.geDiagramContainer' ? container : null) }
  Object.defineProperty(iframe, 'contentDocument', { value: doc, configurable: true })

  return { overlay, iframe }
}

const viewState = { scale: 2, translate: { x: 5, y: 7 } }

describe('drawio graph hit helpers (pure coordinate math, unchanged by the XML-based rewrite)', () => {
  it('converts overlay coordinates through iframe viewport coordinates into graph coordinates', () => {
    const overlayRect = rect(100, 200, 900, 700)
    const iframeRect = rect(150, 260, 900, 700)
    const point = convertOverlayPointToGraph({ x: 75, y: 90 }, overlayRect, iframeRect, (x, y) => ({ x: x + 1000, y: y + 2000 }))

    expect(point).toEqual({ x: 1025, y: 2030 })
  })

  it('computes cell coverage as intersection over cell area', () => {
    const cell = { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }
    const half = { left: 0, top: 0, right: 50, bottom: 100, width: 50, height: 100 }
    const quarter = { left: 25, top: 25, right: 75, bottom: 75, width: 50, height: 50 }

    expect(rectIntersectionRatio(half, cell)).toBe(0.5)
    expect(rectIntersectionRatio(quarter, cell)).toBe(0.25)
  })

  it('builds graph-space rectangles from marquee marks', () => {
    const overlayRect = rect(100, 200, 900, 700)
    const iframeRect = rect(150, 260, 900, 700)
    const graphRect = graphRectFromMarquee(
      { kind: 'marquee', x: 60, y: 90, w: 140, h: 70 },
      overlayRect,
      iframeRect,
      (x, y) => ({ x: x + 1000, y: y + 2000 }),
    )

    expect(graphRect).toEqual({ left: 1010, top: 2030, right: 1150, bottom: 2100, width: 140, height: 70 })
  })
})

describe('resolveDrawioTargetsFromSource (XML geometry + view transform, no live graph instance needed)', () => {
  it('hits only opt when a marquee covers its (scale/translate-transformed) content rect', () => {
    const { overlay, iframe } = makeDom()
    // opt content rect = ((10+5)*2, (20+7)*2, 100*2, 50*2) = (30, 54, 200, 100)
    const targets = resolveDrawioTargetsFromSource(xml, viewState, iframe, overlay, { kind: 'marquee', x: 30, y: 54, w: 200, h: 100 })

    expect(targets).toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1, label: 'Optimizer' }])
  })

  it('hits pln when the marquee covers its content rect instead', () => {
    const { overlay, iframe } = makeDom()
    // pln content rect = ((200+5)*2, (20+7)*2, 100*2, 50*2) = (410, 54, 200, 100)
    const targets = resolveDrawioTargetsFromSource(xml, viewState, iframe, overlay, { kind: 'marquee', x: 410, y: 54, w: 200, h: 100 })

    expect(targets).toEqual([{ cellId: 'pln', cellKind: 'vertex', confidence: 1, label: 'Planner' }])
  })

  it('accounts for iframe/container offsets and container scroll when converting a marquee', () => {
    const overlay = document.createElement('div')
    const iframe = document.createElement('iframe')
    mockRect(overlay, rect(100, 200, 900, 700))
    mockRect(iframe, rect(90, 180, 900, 700))

    const container = document.createElement('div')
    container.className = 'geDiagramContainer'
    mockRect(container, rect(20, 30, 900, 700))
    Object.defineProperty(container, 'scrollLeft', { value: 5, configurable: true })
    Object.defineProperty(container, 'scrollTop', { value: 7, configurable: true })
    Object.defineProperty(iframe, 'contentDocument', { value: { querySelector: (sel: string) => (sel === '.geDiagramContainer' ? container : null) }, configurable: true })

    // opt content rect is (30,54,200,100). With overlay left/top, iframe left/top,
    // container left/top, and scroll applied, that content rect maps back to overlay
    // marquee (35,57,200,100).
    const targets = resolveDrawioTargetsFromSource(xml, viewState, iframe, overlay, { kind: 'marquee', x: 35, y: 57, w: 200, h: 100 })

    expect(targets).toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1, label: 'Optimizer' }])
  })

  it('resolves a point click inside a vertex to that cell', () => {
    const { overlay, iframe } = makeDom()
    // A point well inside opt's content rect (30..230, 54..154).
    const targets = resolveDrawioTargetsFromSource(xml, viewState, iframe, overlay, { kind: 'point', x: 130, y: 100 })

    expect(targets).toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1, label: 'Optimizer' }])
  })

  it('resolves pen strokes sampled across a vertex to that cell', () => {
    const { overlay, iframe } = makeDom()
    const targets = resolveDrawioTargetsFromSource(xml, viewState, iframe, overlay, {
      kind: 'pen',
      points: [
        { x: 40, y: 60 },
        { x: 100, y: 90 },
        { x: 200, y: 120 },
      ],
    })

    expect(targets).toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1, label: 'Optimizer' }])
  })

  it('falls back to a straight source-target line when an edge has no explicit waypoints', () => {
    const noWaypointXml = xml.replace(/<mxGeometry relative="1"[\s\S]*?<\/mxGeometry>/, '<mxGeometry relative="1" as="geometry"/>')
    const { overlay, iframe } = makeDom()
    // Straight line between the two vertex centers: opt center=(60,45) -> content (130,104);
    // pln center=(250,45) -> content (510,104). The marquee covers the full line's x-span but
    // is thin enough (y in [100,108]) to stay clear of either vertex box (y in [54,154] would
    // overlap those too, but EDGE_MARQUEE_THRESHOLD needs most of the *line's length* covered,
    // not the vertices).
    const targets = resolveDrawioTargetsFromSource(noWaypointXml, viewState, iframe, overlay, {
      kind: 'marquee',
      x: 120,
      y: 100,
      w: 400,
      h: 8,
    })

    expect(targets).toEqual([{ cellId: 'e-opt-pln', cellKind: 'edge', confidence: 1 }])
  })

  it('returns nothing when the graph container cannot be found (fails loud, no silent wrong guess)', () => {
    const overlay = document.createElement('div')
    const iframe = document.createElement('iframe')
    Object.defineProperty(iframe, 'contentDocument', { value: { querySelector: () => null }, configurable: true })

    const targets = resolveDrawioTargetsFromSource(xml, viewState, iframe, overlay, { kind: 'marquee', x: 30, y: 54, w: 200, h: 100 })
    expect(targets).toEqual([])
  })

  it('refreshes the view transform before resolving a mark, covering zoom/pan-only view changes', async () => {
    const { overlay, iframe } = makeDom()
    const staleView: DrawioViewState = { scale: 1, translate: { x: 0, y: 0 } }
    const freshView: DrawioViewState = { scale: 1.7, translate: { x: 15, y: 12 } }
    const mark = {
      kind: 'marquee' as const,
      x: (10 + freshView.translate!.x) * freshView.scale!,
      y: (20 + freshView.translate!.y) * freshView.scale!,
      w: 100 * freshView.scale!,
      h: 50 * freshView.scale!,
    }

    expect(resolveDrawioTargetsFromSource(xml, staleView, iframe, overlay, mark)).toEqual([])
    expect(resolveDrawioTargetsFromSource(xml, freshView, iframe, overlay, mark)).toEqual([
      { cellId: 'opt', cellKind: 'vertex', confidence: 1, label: 'Optimizer' },
    ])

    let currentView = staleView
    const hitter = createDrawioGraphHitter(
      () => xml,
      () => currentView,
      iframe,
      overlay,
      async () => {
        currentView = freshView
      },
    )

    await expect(hitter(mark)).resolves.toEqual([{ cellId: 'opt', cellKind: 'vertex', confidence: 1, label: 'Optimizer' }])
  })

  it('limits mxfile hit-testing to the current drawio page reported by view state', () => {
    const { overlay, iframe } = makeDom()
    const mark = { kind: 'marquee' as const, x: 10, y: 20, w: 100, h: 50 }

    expect(resolveDrawioTargetsFromSource(multiPageXml, { scale: 1, translate: { x: 0, y: 0 }, currentPage: 0 }, iframe, overlay, mark)).toEqual([
      { cellId: 'page-one', cellKind: 'vertex', confidence: 1, label: 'Page One' },
    ])
    expect(resolveDrawioTargetsFromSource(multiPageXml, { scale: 1, translate: { x: 0, y: 0 }, currentPage: 1 }, iframe, overlay, mark)).toEqual([
      { cellId: 'page-two', cellKind: 'vertex', confidence: 1, label: 'Page Two' },
    ])
  })
})
