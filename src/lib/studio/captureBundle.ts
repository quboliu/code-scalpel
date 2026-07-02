import type { CanvasAnnotation, AnnotationMark } from './annotations'
import type { FileType } from './store'

/* The Capture bundle (③b): the context one AI request carries. "给足" — additive: the full
   source (the edit target) + every annotation with its geometry + comment. ③b.2 layers on
   image crops, semantic anchors (text range / element id), and selected text. This is the
   contract the backend edit/vision endpoint will receive — frontend-defined first, the same
   way the studio_node API was. */

export type BundledAnnotation = {
  id: string
  comment: string
  markKind: AnnotationMark['kind']
  geometry: { x: number; y: number; w: number; h: number }
  selectedText?: string // semantic floor (text under the mark); the no-vision path
  // ③b.2+: imageDataUrl?, semanticRef?
}

export type CaptureBundle = {
  fileType: FileType
  engine?: string
  source: string
  annotations: BundledAnnotation[]
  // ③b.2: renderImage?, windowed source for large files
}

function bboxOf(m: AnnotationMark): { x: number; y: number; w: number; h: number } {
  if (m.kind === 'marquee') return { x: m.x, y: m.y, w: m.w, h: m.h }
  if (m.kind === 'point') return { x: m.x, y: m.y, w: 0, h: 0 }
  const xs = m.points.map((p) => p.x)
  const ys = m.points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function buildCaptureBundle(
  fileType: FileType,
  source: string,
  annotations: CanvasAnnotation[],
  engine?: string,
): CaptureBundle {
  return {
    fileType,
    engine,
    source,
    annotations: annotations.map((a) => ({
      id: a.id,
      comment: a.comment,
      markKind: a.mark.kind,
      geometry: bboxOf(a.mark),
      selectedText: a.capture?.selectedText,
    })),
  }
}
