/* Canvas annotation model (the ③ core). A mark on the Canvas + a comment, scoped to one
   node, that the AI panel collects as context ("已附上选区"). This first cut captures the
   universal GEOMETRIC marks (pen / marquee / point); semantic anchors (text range,
   diagram element) + the image/source Capture bundle layer onto this next. */

export type AnnotationTool = 'cursor' | 'marquee' | 'pen' | 'comment'

export type AnnotationMark =
  | { kind: 'marquee'; x: number; y: number; w: number; h: number }
  | { kind: 'pen'; points: { x: number; y: number }[] }
  | { kind: 'point'; x: number; y: number }

export type AnnotationTarget = {
  cellId: string
  cellKind: string
  confidence: number
  label?: string
}

export type CanvasAnnotation = {
  id: string
  nodeId: string
  mark: AnnotationMark
  comment: string
  /** 归一化[0,1]的批注区域（相对画布容器），ADR 0031：发给后端做弱定位。 */
  region?: { x: number; y: number; w: number; h: number }
  /** Semantic resolution captured at commit (the no-vision floor, ADR-0006). */
  capture?: { selectedText?: string; semanticRef?: string }
  /** Authoritative drawio cell hits captured at commit. */
  targets?: AnnotationTarget[]
}

export const TOOL_LABEL: Record<AnnotationTool, string> = {
  cursor: 'Cursor',
  marquee: 'Marquee',
  pen: 'Pen',
  comment: 'Comment',
}

export function markKindLabel(m: AnnotationMark): string {
  return m.kind === 'marquee' ? 'Marquee region' : m.kind === 'pen' ? 'Freehand selection' : 'Comment pin'
}
