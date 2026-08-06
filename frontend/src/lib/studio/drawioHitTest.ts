import type { AnnotationMark, AnnotationTarget } from './annotations'
import type { DrawioCell } from './drawioCells'

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number }
type Point = { x: number; y: number }

type Candidate = AnnotationTarget & {
  area: number
  priority: number
}

const MARQUEE_THRESHOLD = 0.5
const EDGE_MARQUEE_THRESHOLD = 0.75
const POINT_SLOP = 24

function rectFromMark(mark: AnnotationMark, overlayRect: DOMRect): Rect {
  if (mark.kind === 'marquee') {
    return {
      left: overlayRect.left + mark.x,
      top: overlayRect.top + mark.y,
      right: overlayRect.left + mark.x + mark.w,
      bottom: overlayRect.top + mark.y + mark.h,
      width: mark.w,
      height: mark.h,
    }
  }
  if (mark.kind === 'point') {
    return {
      left: overlayRect.left + mark.x,
      top: overlayRect.top + mark.y,
      right: overlayRect.left + mark.x,
      bottom: overlayRect.top + mark.y,
      width: 0,
      height: 0,
    }
  }

  const xs = mark.points.map((p) => p.x)
  const ys = mark.points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  const w = Math.max(...xs) - x
  const h = Math.max(...ys) - y
  return {
    left: overlayRect.left + x,
    top: overlayRect.top + y,
    right: overlayRect.left + x + w,
    bottom: overlayRect.top + y + h,
    width: w,
    height: h,
  }
}

function toRect(rect: DOMRect): Rect {
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  }
}

function intersectArea(a: Rect, b: Rect): number {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  return width * height
}

function areaOf(rect: Rect): number {
  return Math.max(0, rect.width) * Math.max(0, rect.height)
}

function containsPoint(rect: Rect, point: Point): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function distanceToRect(rect: Rect, point: Point): number {
  const dx = point.x < rect.left ? rect.left - point.x : point.x > rect.right ? point.x - rect.right : 0
  const dy = point.y < rect.top ? rect.top - point.y : point.y > rect.bottom ? point.y - rect.bottom : 0
  return Math.hypot(dx, dy)
}

function priorityOf(kind: string): number {
  if (kind === 'vertex' || kind === 'group') return 0
  if (kind === 'other') return 1
  return 2
}

function sortCandidates(candidates: Candidate[]): AnnotationTarget[] {
  const bestById = new Map<string, Candidate>()
  candidates.forEach((candidate) => {
    const prev = bestById.get(candidate.cellId)
    if (!prev || candidate.confidence > prev.confidence) bestById.set(candidate.cellId, candidate)
  })

  const deduped = Array.from(bestById.values())
  const hasVertexLike = deduped.some((c) => c.cellKind === 'vertex' || c.cellKind === 'group')
  return deduped
    .filter((c) => !hasVertexLike || c.cellKind !== 'edge')
    .sort((a, b) => a.priority - b.priority || b.confidence - a.confidence || a.area - b.area)
    .map(({ cellId, cellKind, confidence }) => ({ cellId, cellKind, confidence }))
}

function viewportPoints(mark: AnnotationMark, overlayRect: DOMRect): Point[] {
  if (mark.kind === 'point') return [{ x: overlayRect.left + mark.x, y: overlayRect.top + mark.y }]
  if (mark.kind === 'marquee') {
    return [
      { x: overlayRect.left + mark.x + mark.w / 2, y: overlayRect.top + mark.y + mark.h / 2 },
      { x: overlayRect.left + mark.x, y: overlayRect.top + mark.y },
      { x: overlayRect.left + mark.x + mark.w, y: overlayRect.top + mark.y },
      { x: overlayRect.left + mark.x, y: overlayRect.top + mark.y + mark.h },
      { x: overlayRect.left + mark.x + mark.w, y: overlayRect.top + mark.y + mark.h },
    ]
  }

  const points = mark.points
  if (points.length <= 64) return points.map((p) => ({ x: overlayRect.left + p.x, y: overlayRect.top + p.y }))

  const step = Math.ceil(points.length / 64)
  return points.filter((_, index) => index % step === 0).map((p) => ({ x: overlayRect.left + p.x, y: overlayRect.top + p.y }))
}

function cellKindFor(cellId: string, cellMap: Map<string, DrawioCell>): string {
  return cellMap.get(cellId)?.kind ?? 'other'
}

function cellElements(svgLayer: Element): Element[] {
  return Array.from(svgLayer.querySelectorAll('svg [data-cell-id]')).filter((el) => {
    const cellId = el.getAttribute('data-cell-id')?.trim()
    return !!cellId && cellId !== '0' && cellId !== '1'
  })
}

export function resolveDrawioTargets(
  mark: AnnotationMark,
  overlay: HTMLElement,
  svgLayer: Element | null,
  cellMap: Map<string, DrawioCell>,
): AnnotationTarget[] {
  if (!svgLayer) return []

  const overlayRect = overlay.getBoundingClientRect()
  const markRect = rectFromMark(mark, overlayRect)
  const candidates: Candidate[] = []

  for (const el of cellElements(svgLayer)) {
    const cellId = el.getAttribute('data-cell-id')?.trim()
    if (!cellId) continue

    const rect = toRect(el.getBoundingClientRect())
    const area = areaOf(rect)
    if (area <= 0) continue

    const cellKind = cellKindFor(cellId, cellMap)
    const priority = priorityOf(cellKind)

    if (mark.kind === 'marquee') {
      const confidence = intersectArea(markRect, rect) / area
      const threshold = cellKind === 'edge' ? EDGE_MARQUEE_THRESHOLD : MARQUEE_THRESHOLD
      if (confidence >= threshold) candidates.push({ cellId, cellKind, confidence, area, priority })
      continue
    }

    if (mark.kind === 'point') {
      const point = { x: markRect.left, y: markRect.top }
      if (containsPoint(rect, point)) {
        candidates.push({ cellId, cellKind, confidence: 1, area, priority })
      } else {
        const distance = distanceToRect(rect, point)
        if (distance <= POINT_SLOP) {
          candidates.push({ cellId, cellKind, confidence: Math.max(0.05, 1 - distance / POINT_SLOP), area, priority })
        }
      }
      continue
    }

    const points = viewportPoints(mark, overlayRect)
    if (points.length === 0) continue
    const hits = points.filter((point) => containsPoint(rect, point)).length
    const confidence = hits / points.length
    const threshold = cellKind === 'edge' ? 0.5 : 0.2
    if (confidence >= threshold) candidates.push({ cellId, cellKind, confidence, area, priority })
  }

  return sortCandidates(candidates).map((target) => ({
    ...target,
    confidence: Math.round(target.confidence * 1000) / 1000,
  }))
}
