import type { AnnotationMark, AnnotationTarget } from './annotations'
import { parseDrawioCells } from './drawioCells'
import { parseDrawioGeometry, type DrawioGeometry } from './drawioGeometry'

/* Precise marquee/point/pen -> drawio cell hit-testing.
   draw.io's embed iframe (embed=1) never exposes its live mxGraph/EditorUi instance on
   `window` — it's a black box that only talks over postMessage, by design. Scanning global
   properties to "find the graph object" is not a viable strategy against that contract: it
   either finds nothing, or finds an unrelated internal graph instance whose model never
   reflects the loaded diagram (see git history for the incident this replaced). So this
   hit-tester never reaches into the iframe's JS internals. It works entirely from data the
   host already owns or receives over the documented protocol: the current XML source (already
   held by DrawioBoard) for cell geometry, and the view state (scale/translate/currentPage)
   draw.io reports on every load/autosave/save/export event. The only DOM access is a same-origin
   getBoundingClientRect()/scrollLeft read of draw.io's own graph container element — plain
   browser DOM, not a draw.io-internal API, so it isn't subject to the same fragility. */

type Point = { x: number; y: number }
type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number }
type DomRectLike = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>
type Candidate = AnnotationTarget & { area: number; priority: number }

export type DrawioGraphHitter = (mark: AnnotationMark) => Promise<AnnotationTarget[]>

export type DrawioViewState = {
  scale?: number
  translate?: { x: number; y: number }
  currentPage?: number
}

const MARQUEE_THRESHOLD = 0.5
const EDGE_MARQUEE_THRESHOLD = 0.75
const POINT_SLOP = 24
const EDGE_POINT_SLOP = 12
const PEN_THRESHOLD = 0.2
const EDGE_PEN_THRESHOLD = 0.5
const EDGE_PEN_SLOP = 12

function normalizeRect(a: Point, b: Point): Rect {
  const left = Math.min(a.x, b.x)
  const top = Math.min(a.y, b.y)
  const right = Math.max(a.x, b.x)
  const bottom = Math.max(a.y, b.y)
  return { left, top, right, bottom, width: right - left, height: bottom - top }
}

export function intersectArea(a: Rect, b: Rect): number {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  return width * height
}

function areaOf(rect: Rect): number {
  return Math.max(0, rect.width) * Math.max(0, rect.height)
}

export function rectIntersectionRatio(markRect: Rect, cellRect: Rect): number {
  const area = areaOf(cellRect)
  return area > 0 ? intersectArea(markRect, cellRect) / area : 0
}

export function overlayPointToIframeViewport(point: Point, overlayRect: DomRectLike, iframeRect: DomRectLike): Point {
  return {
    x: overlayRect.left + point.x - iframeRect.left,
    y: overlayRect.top + point.y - iframeRect.top,
  }
}

export function convertOverlayPointToGraph(
  point: Point,
  overlayRect: DomRectLike,
  iframeRect: DomRectLike,
  convertIframePoint: (x: number, y: number) => Point | null,
): Point | null {
  const iframePoint = overlayPointToIframeViewport(point, overlayRect, iframeRect)
  return convertIframePoint(iframePoint.x, iframePoint.y)
}

export function graphRectFromMarquee(
  mark: Extract<AnnotationMark, { kind: 'marquee' }>,
  overlayRect: DomRectLike,
  iframeRect: DomRectLike,
  convertIframePoint: (x: number, y: number) => Point | null,
): Rect | null {
  const a = convertOverlayPointToGraph({ x: mark.x, y: mark.y }, overlayRect, iframeRect, convertIframePoint)
  const b = convertOverlayPointToGraph({ x: mark.x + mark.w, y: mark.y + mark.h }, overlayRect, iframeRect, convertIframePoint)
  return a && b ? normalizeRect(a, b) : null
}

function containsPoint(rect: Rect, point: Point): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function distanceToRect(rect: Rect, point: Point): number {
  const dx = point.x < rect.left ? rect.left - point.x : point.x > rect.right ? point.x - rect.right : 0
  const dy = point.y < rect.top ? rect.top - point.y : point.y > rect.bottom ? point.y - rect.bottom : 0
  return Math.hypot(dx, dy)
}

function distancePointToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq <= 0) return Math.hypot(point.x - a.x, point.y - a.y)
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq))
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

function distancePointToPolyline(point: Point, points: Point[]): number {
  if (points.length === 0) return Number.POSITIVE_INFINITY
  if (points.length === 1) return Math.hypot(point.x - points[0].x, point.y - points[0].y)
  let best = Number.POSITIVE_INFINITY
  for (let i = 1; i < points.length; i += 1) {
    best = Math.min(best, distancePointToSegment(point, points[i - 1], points[i]))
  }
  return best
}

function clippedSegmentLength(a: Point, b: Point, rect: Rect): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const total = Math.hypot(dx, dy)
  if (total <= 0) return containsPoint(rect, a) ? total : 0

  let t0 = 0
  let t1 = 1
  const checks: [number, number][] = [
    [-dx, a.x - rect.left],
    [dx, rect.right - a.x],
    [-dy, a.y - rect.top],
    [dy, rect.bottom - a.y],
  ]

  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return 0
      continue
    }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return 0
  }
  return total * Math.max(0, t1 - t0)
}

export function polylineRectIntersectionRatio(points: Point[], rect: Rect): number {
  if (points.length < 2) return points.some((point) => containsPoint(rect, point)) ? 1 : 0
  let total = 0
  let inside = 0
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    total += len
    inside += clippedSegmentLength(a, b, rect)
  }
  return total > 0 ? inside / total : 0
}

function pointSamples(mark: AnnotationMark): Point[] {
  if (mark.kind === 'point') return [{ x: mark.x, y: mark.y }]
  if (mark.kind === 'marquee') {
    return [
      { x: mark.x + mark.w / 2, y: mark.y + mark.h / 2 },
      { x: mark.x, y: mark.y },
      { x: mark.x + mark.w, y: mark.y },
      { x: mark.x, y: mark.y + mark.h },
      { x: mark.x + mark.w, y: mark.y + mark.h },
    ]
  }
  if (mark.points.length <= 64) return mark.points
  const step = Math.ceil(mark.points.length / 64)
  return mark.points.filter((_, index) => index % step === 0)
}

function priorityOf(kind: string): number {
  if (kind === 'vertex' || kind === 'group') return 0
  if (kind === 'other') return 1
  return 2
}

function finishCandidates(candidates: Candidate[], options?: { keepEdgesWithVertices?: boolean }): AnnotationTarget[] {
  const bestById = new Map<string, Candidate>()
  candidates.forEach((candidate) => {
    const prev = bestById.get(candidate.cellId)
    if (!prev || candidate.confidence > prev.confidence) bestById.set(candidate.cellId, candidate)
  })

  const deduped = Array.from(bestById.values())
  const hasVertexLike = deduped.some((c) => c.cellKind === 'vertex' || c.cellKind === 'group')
  return deduped
    .filter((c) => options?.keepEdgesWithVertices || !hasVertexLike || c.cellKind !== 'edge')
    .sort((a, b) => a.priority - b.priority || b.confidence - a.confidence || a.area - b.area)
    .map(({ cellId, cellKind, confidence, label }) => ({
      cellId,
      cellKind,
      confidence: Math.round(confidence * 1000) / 1000,
      ...(label ? { label } : {}),
    }))
}

/** Finds draw.io's own graph container element inside the (same-origin) iframe document.
 *  This is a plain DOM/CSS-class lookup against draw.io's rendered UI chrome — stable across
 *  versions in a way that reaching for an internal JS instance name is not. */
function findGraphContainer(iframe: HTMLIFrameElement): HTMLElement | null {
  const doc = iframe.contentDocument
  if (!doc) return null
  return (
    doc.querySelector<HTMLElement>('.geDiagramContainer') ??
    doc.querySelector<HTMLElement>('.mxGraphContainer') ??
    doc.querySelector<HTMLElement>('[tabindex] > svg')?.parentElement ??
    null
  )
}

/** iframe-viewport point -> draw.io "content" pixel space (same space mxGraph's own
 *  CellState.x/y/width/height live in): container-relative, scroll-adjusted. Mirrors
 *  mxUtils.convertPoint's page-offset math using the plain DOM container, since we don't
 *  have (and don't need) the mxGraph instance to do this arithmetic. */
function makeContainerPointConverter(container: HTMLElement, overlayRect: DomRectLike, iframeRect: DomRectLike): (point: Point) => Point {
  const convertIframePoint = (x: number, y: number): Point => {
    const rect = container.getBoundingClientRect()
    return {
      x: x - rect.left + container.scrollLeft,
      y: y - rect.top + container.scrollTop,
    }
  }
  // convertIframePoint never returns null, so neither does this — narrow away the shared
  // (nullable) convertOverlayPointToGraph signature used by the mxUtils-based callers.
  return (point: Point) => convertOverlayPointToGraph(point, overlayRect, iframeRect, convertIframePoint) as Point
}

function modelToContentRect(geom: { x: number; y: number; width: number; height: number }, scale: number, translate: Point): Rect {
  const left = (geom.x + translate.x) * scale
  const top = (geom.y + translate.y) * scale
  return { left, top, right: left + geom.width * scale, bottom: top + geom.height * scale, width: geom.width * scale, height: geom.height * scale }
}

function modelToContentPoints(points: Point[], scale: number, translate: Point): Point[] {
  return points.map((p) => ({ x: (p.x + translate.x) * scale, y: (p.y + translate.y) * scale }))
}

function candidateFrom(id: string, kind: string, label: string | undefined, confidence: number, area: number): Candidate {
  return { cellId: id, cellKind: kind, confidence, ...(label ? { label } : {}), area, priority: priorityOf(kind) }
}

function currentPageXml(mxXml: string, currentPage: number | undefined): string {
  if (typeof DOMParser === 'undefined' || !Number.isFinite(currentPage)) return mxXml
  const doc = new DOMParser().parseFromString(mxXml, 'application/xml')
  if (doc.querySelector('parsererror')) return mxXml
  const diagrams = Array.from(doc.getElementsByTagName('diagram'))
  if (diagrams.length <= 1) return mxXml
  const diagram = diagrams[Math.max(0, Math.min(diagrams.length - 1, Math.trunc(currentPage as number)))]
  const graphModel = Array.from(diagram.children).find((child) => child.tagName === 'mxGraphModel')
  return graphModel ? new XMLSerializer().serializeToString(graphModel) : mxXml
}

export function resolveDrawioTargetsFromSource(
  xml: string,
  viewState: DrawioViewState | null | undefined,
  iframe: HTMLIFrameElement | null,
  overlay: HTMLElement | null,
  mark: AnnotationMark,
): AnnotationTarget[] {
  if (!iframe || !overlay || !xml.trim()) return []
  const container = findGraphContainer(iframe)
  if (!container) return []

  const scale = viewState?.scale ?? 1
  const translate = viewState?.translate ?? { x: 0, y: 0 }
  const sourceXml = currentPageXml(xml, viewState?.currentPage)
  const overlayRect = overlay.getBoundingClientRect()
  const iframeRect = iframe.getBoundingClientRect()
  const toContentPoint = makeContainerPointConverter(container, overlayRect, iframeRect)

  const meta = parseDrawioCells(sourceXml)
  const geometry = parseDrawioGeometry(sourceXml)
  const candidates: Candidate[] = []

  function cellRect(id: string): { rect: Rect | null; points: Point[] | null; geom: DrawioGeometry } | null {
    const geom = geometry.get(id)
    if (!geom) return null
    if (geom.kind === 'vertex') return { rect: modelToContentRect(geom, scale, translate), points: null, geom }
    const points = geom.points ? modelToContentPoints(geom.points, scale, translate) : null
    return { rect: null, points, geom }
  }

  if (mark.kind === 'marquee') {
    const a = toContentPoint({ x: mark.x, y: mark.y })
    const b = toContentPoint({ x: mark.x + mark.w, y: mark.y + mark.h })
    const markRect = normalizeRect(a, b)

    geometry.forEach((geom, id) => {
      const info = meta.get(id)
      const label = info?.label
      if (geom.kind === 'edge') {
        const resolved = cellRect(id)
        if (!resolved?.points) return
        const confidence = polylineRectIntersectionRatio(resolved.points, markRect)
        if (confidence >= EDGE_MARQUEE_THRESHOLD) candidates.push(candidateFrom(id, 'edge', label, confidence, confidence))
        return
      }
      const resolved = cellRect(id)
      if (!resolved?.rect || areaOf(resolved.rect) <= 0) return
      const confidence = rectIntersectionRatio(markRect, resolved.rect)
      if (confidence >= MARQUEE_THRESHOLD) candidates.push(candidateFrom(id, info?.kind ?? 'vertex', label, confidence, areaOf(resolved.rect)))
    })
    return finishCandidates(candidates)
  }

  if (mark.kind === 'point') {
    const point = toContentPoint({ x: mark.x, y: mark.y })
    geometry.forEach((geom, id) => {
      const info = meta.get(id)
      const label = info?.label
      if (geom.kind === 'edge') {
        const resolved = cellRect(id)
        if (!resolved?.points) return
        const distance = distancePointToPolyline(point, resolved.points)
        if (distance <= EDGE_POINT_SLOP) candidates.push(candidateFrom(id, 'edge', label, Math.max(0.05, 1 - distance / EDGE_POINT_SLOP), distance))
        return
      }
      const resolved = cellRect(id)
      if (!resolved?.rect || areaOf(resolved.rect) <= 0) return
      if (containsPoint(resolved.rect, point)) {
        candidates.push(candidateFrom(id, info?.kind ?? 'vertex', label, 1, areaOf(resolved.rect)))
      } else {
        const distance = distanceToRect(resolved.rect, point)
        if (distance <= POINT_SLOP) candidates.push(candidateFrom(id, info?.kind ?? 'vertex', label, Math.max(0.05, 1 - distance / POINT_SLOP), areaOf(resolved.rect)))
      }
    })
    return finishCandidates(candidates)
  }

  // pen
  const samples = pointSamples(mark).map(toContentPoint)
  if (!samples.length) return []
  geometry.forEach((geom, id) => {
    const info = meta.get(id)
    const label = info?.label
    if (geom.kind === 'edge') {
      const resolved = cellRect(id)
      if (!resolved?.points || resolved.points.length < 2) return
      const hits = samples.filter((point) => distancePointToPolyline(point, resolved.points as Point[]) <= EDGE_PEN_SLOP).length
      const confidence = hits / samples.length
      if (confidence >= EDGE_PEN_THRESHOLD) candidates.push(candidateFrom(id, 'edge', label, confidence, confidence))
      return
    }
    const resolved = cellRect(id)
    if (!resolved?.rect || areaOf(resolved.rect) <= 0) return
    const hits = samples.filter((point) => containsPoint(resolved.rect as Rect, point)).length
    const confidence = hits / samples.length
    if (confidence >= PEN_THRESHOLD) candidates.push(candidateFrom(id, info?.kind ?? 'vertex', label, confidence, areaOf(resolved.rect)))
  })
  return finishCandidates(candidates)
}

/** Builds a hitter bound to live (mutable) sources: DrawioBoard keeps `getXml`/`getViewState`
 *  reading refs that update on every edit/view change, so the hitter never goes stale and
 *  never needs to be "found" or retried — it's available as soon as the iframe + overlay
 *  DOM nodes exist. */
export function createDrawioGraphHitter(
  getXml: () => string,
  getViewState: () => DrawioViewState | null,
  iframe: HTMLIFrameElement,
  overlay: HTMLElement,
  refreshViewState?: () => Promise<void>,
): DrawioGraphHitter {
  return async (mark) => {
    await refreshViewState?.()
    return resolveDrawioTargetsFromSource(getXml(), getViewState(), iframe, overlay, mark)
  }
}
