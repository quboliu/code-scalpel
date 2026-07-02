'use client'

import { useRef, useState } from 'react'

import type { AnnotationTool, AnnotationMark, CanvasAnnotation } from '@/lib/studio/annotations'

/* The shared annotation overlay (③a). A transparent layer above whatever editor the
   Canvas mounts. When a tool other than 光标 is active it captures geometric marks
   (画笔 freehand / 框选 rectangle / 评论 point); a comment popover then attaches the mark
   to the AI panel via onCommit. With 光标 it's pointer-events-none so the editor works. */

let aseq = 0

type ResolveAnnotationResult = {
  selectedText?: string
  semanticRef?: string
  targets?: CanvasAnnotation['targets']
}

function MarkShape({ mark, faint, processing }: { mark: AnnotationMark; faint?: boolean; processing?: boolean }) {
  const stroke = processing ? '#2563eb' : faint ? 'rgba(37,99,235,0.4)' : '#2563eb'
  const fill = processing ? 'rgba(37,99,235,0.08)' : faint ? 'rgba(37,99,235,0.06)' : 'rgba(37,99,235,0.12)'
  const dash = processing ? '7 4' : '5 3'
  const processingClass = processing ? 'studio-annotation-processing' : undefined
  if (mark.kind === 'marquee') {
    return (
      <rect
        className={processingClass}
        x={mark.x}
        y={mark.y}
        width={mark.w}
        height={mark.h}
        rx={6}
        fill={fill}
        stroke={stroke}
        strokeWidth={processing ? 2 : 1.5}
        strokeDasharray={dash}
      />
    )
  }
  if (mark.kind === 'pen') {
    return (
      <polyline
        className={processingClass}
        points={mark.points.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none"
        stroke={stroke}
        strokeWidth={processing ? 3 : 2.5}
        strokeDasharray={processing ? dash : undefined}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    )
  }
  return (
    <circle
      className={processingClass}
      cx={mark.x}
      cy={mark.y}
      r={9}
      fill={fill}
      stroke={stroke}
      strokeWidth={processing ? 2.5 : 2}
      strokeDasharray={processing ? dash : undefined}
    />
  )
}

function anchorOf(mark: AnnotationMark): { x: number; y: number } {
  if (mark.kind === 'marquee') return { x: mark.x, y: mark.y + mark.h }
  if (mark.kind === 'point') return { x: mark.x, y: mark.y }
  const last = mark.points[mark.points.length - 1] ?? { x: 0, y: 0 }
  return { x: last.x, y: last.y }
}

function bboxOf(mark: AnnotationMark): { x: number; y: number; w: number; h: number } {
  if (mark.kind === 'marquee') return { x: mark.x, y: mark.y, w: mark.w, h: mark.h }
  if (mark.kind === 'point') return { x: mark.x, y: mark.y, w: 0, h: 0 }
  const xs = mark.points.map((p) => p.x)
  const ys = mark.points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

export default function AnnotationOverlay({
  tool,
  nodeId,
  annotations,
  annotationsProcessing = false,
  onCommit,
  onDone,
  resolve,
}: {
  tool: AnnotationTool
  nodeId: string
  annotations: CanvasAnnotation[]
  annotationsProcessing?: boolean
  onCommit: (a: CanvasAnnotation) => void
  onDone: () => void
  resolve?: (mark: AnnotationMark, overlay: HTMLElement) => ResolveAnnotationResult | undefined | Promise<ResolveAnnotationResult | undefined>
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const startRef = useRef<{ x: number; y: number } | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [pending, setPending] = useState<AnnotationMark | null>(null)
  const [comment, setComment] = useState('')
  const [committing, setCommitting] = useState(false)
  const [error, setError] = useState('')

  const active = tool !== 'cursor'

  function rel(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function onDown(e: React.PointerEvent) {
    if (!active || pending) return
    setError('')
    ref.current?.setPointerCapture(e.pointerId)
    const p = rel(e)
    if (tool === 'comment') {
      setPending({ kind: 'point', x: p.x, y: p.y })
      return
    }
    startRef.current = p
    setDrawing(true)
    setPending(tool === 'pen' ? { kind: 'pen', points: [p] } : { kind: 'marquee', x: p.x, y: p.y, w: 0, h: 0 })
  }

  function onMove(e: React.PointerEvent) {
    if (!drawing) return
    const p = rel(e)
    if (tool === 'pen') {
      setPending((m) => (m && m.kind === 'pen' ? { kind: 'pen', points: [...m.points, p] } : m))
    } else if (tool === 'marquee' && startRef.current) {
      const s = startRef.current
      setPending({ kind: 'marquee', x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) })
    }
  }

  function onUp() {
    setDrawing(false)
  }

  async function commit() {
    if (!pending || committing) return
    setCommitting(true)
    setError('')
    let capture: { selectedText?: string; semanticRef?: string } | undefined
    let targets: CanvasAnnotation['targets'] | undefined
    let region: CanvasAnnotation['region'] | undefined
    try {
      if (ref.current) {
        const r = ref.current.getBoundingClientRect()
        const bb = bboxOf(pending)
        if (r.width > 0 && r.height > 0) {
          const left = clamp01(bb.x / r.width)
          const top = clamp01(bb.y / r.height)
          const right = clamp01((bb.x + bb.w) / r.width)
          const bottom = clamp01((bb.y + bb.h) / r.height)
          region = { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) }
        }
        const resolved = await resolve?.(pending, ref.current)
        if (resolved?.selectedText || resolved?.semanticRef) {
          capture = { selectedText: resolved.selectedText, semanticRef: resolved.semanticRef }
        }
        targets = resolved?.targets
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setCommitting(false)
      return
    }
    onCommit({ id: `ann-${++aseq}`, nodeId, mark: pending, comment: comment.trim(), region, capture, targets })
    setPending(null)
    setComment('')
    startRef.current = null
    setCommitting(false)
    onDone()
  }

  function cancel() {
    setPending(null)
    setComment('')
    setError('')
    startRef.current = null
  }

  const anchor = pending ? anchorOf(pending) : null

  return (
    <div
      ref={ref}
      className={`absolute inset-0 z-10 ${active ? 'cursor-crosshair' : 'pointer-events-none'}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
    >
      <svg className="absolute inset-0 h-full w-full" style={{ pointerEvents: 'none' }}>
        {annotations.map((a) => (
          <MarkShape key={a.id} mark={a.mark} faint processing={annotationsProcessing} />
        ))}
        {pending && <MarkShape mark={pending} />}
      </svg>
      <style>{`
        @keyframes studio-annotation-march {
          to {
            stroke-dashoffset: -11;
          }
        }
        .studio-annotation-processing {
          animation: studio-annotation-march 0.75s linear infinite;
        }
      `}</style>

      {pending && anchor && (
        <div
          className="absolute z-20 w-64 rounded-xl border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-900"
          style={{ left: Math.max(4, Math.min(anchor.x, (ref.current?.clientWidth ?? 400) - 260)), top: anchor.y + 8 }}
        >
          <textarea
            autoFocus
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            placeholder="Add a note (optional)..."
            className="w-full resize-none bg-transparent text-[13px] outline-none"
          />
          <div className="mt-1 flex items-center justify-end gap-2">
            {error && <div className="mr-auto max-w-[150px] truncate text-[11px] text-rose-600 dark:text-rose-300">{error}</div>}
            <button
              onClick={cancel}
              disabled={committing}
              className="rounded-md px-2 py-1 text-[12px] text-gray-500 hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              onClick={commit}
              disabled={committing}
              className="rounded-md bg-blue-600 px-2.5 py-1 text-[12px] text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {committing ? 'Resolving...' : 'Send to AI'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
