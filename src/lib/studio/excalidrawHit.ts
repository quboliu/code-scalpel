import type { AnnotationMark, AnnotationTarget } from './annotations'

type Point = { x: number; y: number }
type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number }

type ExcalidrawElement = {
  id?: string
  type?: string
  x?: number
  y?: number
  width?: number
  height?: number
  angle?: number
  text?: string
  isDeleted?: boolean
}

type Candidate = AnnotationTarget & {
  area: number
}

export type ExcalidrawHitter = (mark: AnnotationMark) => AnnotationTarget[]

const MARQUEE_THRESHOLD = 0.5
const POINT_SLOP = 24
const PEN_THRESHOLD = 0.2

function zoomValue(appState: any): number {
  const raw = typeof appState?.zoom === 'number' ? appState.zoom : appState?.zoom?.value
  const zoom = Number(raw)
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1
}

export function viewportPointToExcalidrawScene(point: Point, appState: any): Point {
  const zoom = zoomValue(appState)
  return {
    x: point.x / zoom - Number(appState?.scrollX ?? 0),
    y: point.y / zoom - Number(appState?.scrollY ?? 0),
  }
}

function normalizeRect(a: Point, b: Point): Rect {
  const left = Math.min(a.x, b.x)
  const top = Math.min(a.y, b.y)
  const right = Math.max(a.x, b.x)
  const bottom = Math.max(a.y, b.y)
  return { left, top, right, bottom, width: right - left, height: bottom - top }
}

function sceneRectFromMark(mark: AnnotationMark, appState: any): Rect | null {
  if (mark.kind === 'marquee') {
    return normalizeRect(
      viewportPointToExcalidrawScene({ x: mark.x, y: mark.y }, appState),
      viewportPointToExcalidrawScene({ x: mark.x + mark.w, y: mark.y + mark.h }, appState),
    )
  }
  if (mark.kind === 'point') {
    const p = viewportPointToExcalidrawScene({ x: mark.x, y: mark.y }, appState)
    return { left: p.x, top: p.y, right: p.x, bottom: p.y, width: 0, height: 0 }
  }
  if (!mark.points.length) return null
  const xs = mark.points.map((p) => p.x)
  const ys = mark.points.map((p) => p.y)
  return normalizeRect(
    viewportPointToExcalidrawScene({ x: Math.min(...xs), y: Math.min(...ys) }, appState),
    viewportPointToExcalidrawScene({ x: Math.max(...xs), y: Math.max(...ys) }, appState),
  )
}

function rotatedElementRect(el: ExcalidrawElement): Rect | null {
  const x = Number(el.x)
  const y = Number(el.y)
  const width = Number(el.width)
  const height = Number(el.height)
  if (![x, y, width, height].every(Number.isFinite) || width < 0 || height < 0) return null
  const angle = Number(el.angle ?? 0)
  if (!Number.isFinite(angle) || Math.abs(angle) < 0.0001) return normalizeRect({ x, y }, { x: x + width, y: y + height })

  const cx = x + width / 2
  const cy = y + height / 2
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const corners = [
    { x, y },
    { x: x + width, y },
    { x, y: y + height },
    { x: x + width, y: y + height },
  ].map((p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
  })
  return normalizeRect(
    { x: Math.min(...corners.map((p) => p.x)), y: Math.min(...corners.map((p) => p.y)) },
    { x: Math.max(...corners.map((p) => p.x)), y: Math.max(...corners.map((p) => p.y)) },
  )
}

function areaOf(rect: Rect): number {
  return Math.max(0, rect.width) * Math.max(0, rect.height)
}

function intersectArea(a: Rect, b: Rect): number {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  return width * height
}

function containsPoint(rect: Rect, point: Point): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function distanceToRect(rect: Rect, point: Point): number {
  const dx = point.x < rect.left ? rect.left - point.x : point.x > rect.right ? point.x - rect.right : 0
  const dy = point.y < rect.top ? rect.top - point.y : point.y > rect.bottom ? point.y - rect.bottom : 0
  return Math.hypot(dx, dy)
}

function pointSamples(mark: AnnotationMark, appState: any): Point[] {
  if (mark.kind === 'point') return [viewportPointToExcalidrawScene({ x: mark.x, y: mark.y }, appState)]
  if (mark.kind === 'marquee') {
    return [
      { x: mark.x + mark.w / 2, y: mark.y + mark.h / 2 },
      { x: mark.x, y: mark.y },
      { x: mark.x + mark.w, y: mark.y },
      { x: mark.x, y: mark.y + mark.h },
      { x: mark.x + mark.w, y: mark.y + mark.h },
    ].map((p) => viewportPointToExcalidrawScene(p, appState))
  }
  const points = mark.points.length <= 64 ? mark.points : mark.points.filter((_, index) => index % Math.ceil(mark.points.length / 64) === 0)
  return points.map((p) => viewportPointToExcalidrawScene(p, appState))
}

function labelOf(el: ExcalidrawElement): string {
  const text = typeof el.text === 'string' ? el.text.replace(/\s+/g, ' ').trim() : ''
  if (text) return text.slice(0, 80)
  const type = el.type || 'element'
  const width = Number.isFinite(Number(el.width)) ? Math.round(Number(el.width)) : 0
  const height = Number.isFinite(Number(el.height)) ? Math.round(Number(el.height)) : 0
  return width || height ? `${type} ${width}x${height}` : type
}

function candidateForElement(el: ExcalidrawElement, confidence: number, area = 0): Candidate | null {
  if (!el.id || el.isDeleted) return null
  return {
    cellId: String(el.id),
    cellKind: String(el.type || 'element'),
    confidence,
    label: labelOf(el),
    area,
  }
}

function selectedIds(appState: any): Set<string> {
  const raw = appState?.selectedElementIds
  if (!raw || typeof raw !== 'object') return new Set()
  return new Set(
    Object.entries(raw)
      .filter(([, selected]) => !!selected)
      .map(([id]) => id),
  )
}

function finish(candidates: Candidate[]): AnnotationTarget[] {
  const bestById = new Map<string, Candidate>()
  candidates.forEach((candidate) => {
    const prev = bestById.get(candidate.cellId)
    if (!prev || candidate.confidence > prev.confidence) bestById.set(candidate.cellId, candidate)
  })
  return Array.from(bestById.values())
    .sort((a, b) => b.confidence - a.confidence || a.area - b.area)
    .map(({ cellId, cellKind, confidence, label }) => ({
      cellId,
      cellKind,
      confidence: Math.round(confidence * 1000) / 1000,
      ...(label ? { label } : {}),
    }))
}

export function resolveExcalidrawTargets(mark: AnnotationMark, elements: unknown[], appState: any): AnnotationTarget[] {
  const liveElements = elements.filter((el): el is ExcalidrawElement => !!el && typeof el === 'object' && !(el as ExcalidrawElement).isDeleted)
  const candidates: Candidate[] = []
  const explicit = selectedIds(appState)
  liveElements.forEach((el) => {
    if (el.id && explicit.has(el.id)) {
      const candidate = candidateForElement(el, 1)
      if (candidate) candidates.push(candidate)
    }
  })

  const markRect = sceneRectFromMark(mark, appState)
  if (!markRect) return finish(candidates)

  for (const el of liveElements) {
    const rect = rotatedElementRect(el)
    if (!rect) continue
    const area = areaOf(rect)
    if (area <= 0) continue

    if (mark.kind === 'marquee') {
      const confidence = intersectArea(markRect, rect) / area
      if (confidence >= MARQUEE_THRESHOLD) {
        const candidate = candidateForElement(el, confidence, area)
        if (candidate) candidates.push(candidate)
      }
      continue
    }

    if (mark.kind === 'point') {
      const point = { x: markRect.left, y: markRect.top }
      if (containsPoint(rect, point)) {
        const candidate = candidateForElement(el, 1, area)
        if (candidate) candidates.push(candidate)
      } else {
        const distance = distanceToRect(rect, point)
        if (distance <= POINT_SLOP) {
          const candidate = candidateForElement(el, Math.max(0.05, 1 - distance / POINT_SLOP), area)
          if (candidate) candidates.push(candidate)
        }
      }
      continue
    }

    const samples = pointSamples(mark, appState)
    if (!samples.length) continue
    const confidence = samples.filter((point) => containsPoint(rect, point)).length / samples.length
    if (confidence >= PEN_THRESHOLD) {
      const candidate = candidateForElement(el, confidence, area)
      if (candidate) candidates.push(candidate)
    }
  }

  return finish(candidates)
}

export function createExcalidrawHitter(api: any): ExcalidrawHitter {
  return (mark) => resolveExcalidrawTargets(mark, api?.getSceneElements?.() ?? [], api?.getAppState?.() ?? {})
}
