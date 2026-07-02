import type { CanvasAnnotation, AnnotationMark } from './annotations'
import type { DrawAgentImage } from './drawAgent'

export type VisualImageExporter = (annotations: CanvasAnnotation[]) => Promise<DrawAgentImage | null>

type Size = { width: number; height: number }
type Point = { x: number; y: number }

export type VisualBaseExport = {
  dataUrl: string
  mapContainerPointToImage?: (point: Point, imageSize: Size) => Point | null
}

export type VisualBoardExport = string | VisualBaseExport

const MAX_EDGE = 1600

function asDataUrl(value: string): string {
  return value.startsWith('data:') ? value : `data:image/png;base64,${value}`
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Unable to load exported diagram image'))
    img.src = src
  })
}

function payloadFromDataUrl(dataUrl: string): DrawAgentImage | null {
  const [, dataBase64] = dataUrl.split(',', 2)
  if (!dataBase64) return null
  return { mime_type: 'image/png', data_base64: dataBase64 }
}

function fitSize(size: Size): Size {
  const width = Math.max(1, Math.round(size.width))
  const height = Math.max(1, Math.round(size.height))
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

function drawStroke(ctx: CanvasRenderingContext2D, draw: () => void, color: string, width: number, dashed = false) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (dashed) ctx.setLineDash([9, 6])
  draw()
  ctx.stroke()
  ctx.restore()
}

function drawMark(ctx: CanvasRenderingContext2D, mark: AnnotationMark, mapPoint: (point: Point) => Point | null, index: number) {
  const drawPath = () => {
    ctx.beginPath()
    if (mark.kind === 'marquee') {
      const a = mapPoint({ x: mark.x, y: mark.y })
      const b = mapPoint({ x: mark.x + mark.w, y: mark.y + mark.h })
      if (!a || !b) return
      ctx.roundRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y), 10)
    } else if (mark.kind === 'pen') {
      let started = false
      mark.points.forEach((p, i) => {
        const mapped = mapPoint(p)
        if (!mapped) return
        if (!started || i === 0) {
          started = true
          ctx.moveTo(mapped.x, mapped.y)
        } else {
          ctx.lineTo(mapped.x, mapped.y)
        }
      })
    } else {
      const p = mapPoint({ x: mark.x, y: mark.y })
      if (!p) return
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2)
    }
  }
  const dashed = mark.kind === 'marquee'
  drawStroke(ctx, drawPath, 'rgba(255,255,255,0.95)', 8, dashed)
  drawStroke(ctx, drawPath, '#2563eb', 4, dashed)

  const anchor =
    mark.kind === 'marquee'
      ? mapPoint({ x: mark.x, y: mark.y })
      : mark.kind === 'point'
        ? mapPoint({ x: mark.x, y: mark.y })
        : mapPoint(mark.points[0] ?? { x: 0, y: 0 })
  if (!anchor) return

  const label = String(index + 1)
  ctx.save()
  ctx.font = '700 13px sans-serif'
  const w = Math.max(20, ctx.measureText(label).width + 12)
  const x = Math.max(4, anchor.x - 2)
  const y = Math.max(4, anchor.y - 28)
  ctx.fillStyle = '#2563eb'
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(x, y, w, 20, 10)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + 10)
  ctx.restore()
}

export async function composeAnnotatedPng(
  baseExport: VisualBoardExport,
  annotations: CanvasAnnotation[],
  containerSize: Size,
): Promise<DrawAgentImage | null> {
  if (!annotations.length || containerSize.width <= 0 || containerSize.height <= 0) return null
  const base = typeof baseExport === 'string' ? { dataUrl: baseExport } : baseExport
  const img = await loadImage(asDataUrl(base.dataUrl))
  const imageSize = { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height }
  const drawInImageSpace = !!base.mapContainerPointToImage && imageSize.width > 0 && imageSize.height > 0
  const sourceSize = drawInImageSpace ? imageSize : containerSize
  const outSize = fitSize(sourceSize)
  const canvas = document.createElement('canvas')
  canvas.width = outSize.width
  canvas.height = outSize.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const sx = canvas.width / sourceSize.width
  const sy = canvas.height / sourceSize.height
  const mapPoint = (point: Point): Point | null => {
    const p = drawInImageSpace ? base.mapContainerPointToImage?.(point, imageSize) : point
    return p ? { x: p.x * sx, y: p.y * sy } : null
  }
  annotations.forEach((a, i) => drawMark(ctx, a.mark, mapPoint, i))
  return payloadFromDataUrl(canvas.toDataURL('image/png'))
}

export function captureLargestCanvas(root: HTMLElement): string | null {
  const rootRect = root.getBoundingClientRect()
  if (rootRect.width <= 0 || rootRect.height <= 0) return null
  const canvases = Array.from(root.querySelectorAll('canvas'))
    .filter((canvas) => canvas.width > 0 && canvas.height > 0)
    .sort((a, b) => b.width * b.height - a.width * a.height)
  const source = canvases[0]
  if (!source) return null

  try {
    const outSize = fitSize({ width: rootRect.width, height: rootRect.height })
    const scale = outSize.width / rootRect.width
    const sourceRect = source.getBoundingClientRect()
    const canvas = document.createElement('canvas')
    canvas.width = outSize.width
    canvas.height = outSize.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(
      source,
      (sourceRect.left - rootRect.left) * scale,
      (sourceRect.top - rootRect.top) * scale,
      sourceRect.width * scale,
      sourceRect.height * scale,
    )
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}
