/* Parses <mxCell>/<mxGeometry> straight from the source XML into absolute canvas-space
   geometry (walking parent offsets for nested/grouped cells). This is the authoritative
   geometry source for hit-testing: draw.io's embed mode never exposes its live mxGraph
   instance to the host page (see drawioGraphHit.ts), so precise selection has to be
   computed from the same XML the host already owns, combined with the view transform
   (scale/translate) draw.io reports over postMessage. */

export type Point = { x: number; y: number }

export type DrawioVertexGeometry = { kind: 'vertex'; x: number; y: number; width: number; height: number }
export type DrawioEdgeGeometry = { kind: 'edge'; points: Point[] | null; sourceId: string | null; targetId: string | null }
export type DrawioGeometry = DrawioVertexGeometry | DrawioEdgeGeometry

type RawGeometry = { x: number; y: number; width: number; height: number } | null
type RawEdgePoints = Point[] | null

function numAttr(el: Element, name: string): number | null {
  const raw = el.getAttribute(name)
  if (raw == null) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function firstChildGeometry(cellEl: Element): Element | null {
  for (const child of Array.from(cellEl.children)) {
    if (child.tagName === 'mxGeometry') return child
  }
  return null
}

function rawVertexGeometry(geomEl: Element | null): RawGeometry {
  if (!geomEl) return null
  const x = numAttr(geomEl, 'x') ?? 0
  const y = numAttr(geomEl, 'y') ?? 0
  const width = numAttr(geomEl, 'width')
  const height = numAttr(geomEl, 'height')
  if (width == null || height == null) return null
  return { x, y, width, height }
}

function rawEdgePoints(geomEl: Element | null): RawEdgePoints {
  if (!geomEl) return null
  const pointsArray = Array.from(geomEl.children).find((c) => c.tagName === 'Array' && c.getAttribute('as') === 'points')
  if (!pointsArray) return null
  const points = Array.from(pointsArray.children)
    .filter((c) => c.tagName === 'mxPoint')
    .map((c) => {
      const x = numAttr(c, 'x')
      const y = numAttr(c, 'y')
      return x != null && y != null ? { x, y } : null
    })
    .filter((p): p is Point => !!p)
  return points.length ? points : null
}

/** Resolves a cell's own (parent-relative) geometry into absolute canvas coordinates by
 *  walking up the parent chain and summing offsets. Layer "0"/"1" contribute no offset. */
function resolveAbsolute(
  cellId: string,
  rawById: Map<string, RawGeometry>,
  parentById: Map<string, string>,
  cache: Map<string, RawGeometry>,
): RawGeometry {
  if (cache.has(cellId)) return cache.get(cellId) ?? null
  const own = rawById.get(cellId) ?? null
  if (!own) {
    cache.set(cellId, null)
    return null
  }
  const parentId = parentById.get(cellId)
  if (!parentId || parentId === '0' || parentId === '1') {
    cache.set(cellId, own)
    return own
  }
  const parentAbs = resolveAbsolute(parentId, rawById, parentById, cache)
  const abs = parentAbs ? { x: own.x + parentAbs.x, y: own.y + parentAbs.y, width: own.width, height: own.height } : own
  cache.set(cellId, abs)
  return abs
}

function offsetPoints(points: Point[] | null, offset: Point | null): Point[] | null {
  if (!points || !offset) return points
  return points.map((p) => ({ x: p.x + offset.x, y: p.y + offset.y }))
}

export function parseDrawioGeometry(mxXml: string): Map<string, DrawioGeometry> {
  const result = new Map<string, DrawioGeometry>()
  if (!mxXml.trim() || typeof DOMParser === 'undefined') return result

  const doc = new DOMParser().parseFromString(mxXml, 'application/xml')
  if (doc.querySelector('parsererror')) return result

  const cellEls = Array.from(doc.getElementsByTagName('mxCell'))
  const parentById = new Map<string, string>()
  const rawVertexById = new Map<string, RawGeometry>()
  const edgeMeta = new Map<string, { points: RawEdgePoints; sourceId: string | null; targetId: string | null }>()

  cellEls.forEach((el) => {
    const id = (el.getAttribute('id') || '').trim()
    if (!id) return
    const parent = (el.getAttribute('parent') || '').trim()
    if (parent) parentById.set(id, parent)

    const isEdge = el.getAttribute('edge') === '1'
    const geomEl = firstChildGeometry(el)
    if (isEdge) {
      edgeMeta.set(id, {
        points: rawEdgePoints(geomEl),
        sourceId: (el.getAttribute('source') || '').trim() || null,
        targetId: (el.getAttribute('target') || '').trim() || null,
      })
    } else if (el.getAttribute('vertex') === '1') {
      rawVertexById.set(id, rawVertexGeometry(geomEl))
    }
  })

  const cache = new Map<string, RawGeometry>()
  const vertexAbsById = new Map<string, RawGeometry>()
  rawVertexById.forEach((_raw, id) => {
    const abs = resolveAbsolute(id, rawVertexById, parentById, cache)
    vertexAbsById.set(id, abs)
    if (abs) result.set(id, { kind: 'vertex', ...abs })
  })

  edgeMeta.forEach((meta, id) => {
    const parentId = parentById.get(id)
    const parentOffset =
      parentId && parentId !== '0' && parentId !== '1' ? resolveAbsolute(parentId, rawVertexById, parentById, cache) : null
    let points = offsetPoints(meta.points, parentOffset)

    if (!points) {
      // No explicit waypoints (routing is computed dynamically by the graph engine we can't
      // reach) — best-effort straight line between the connected vertices' centers.
      const source = meta.sourceId ? vertexAbsById.get(meta.sourceId) : null
      const target = meta.targetId ? vertexAbsById.get(meta.targetId) : null
      if (source && target) {
        points = [
          { x: source.x + source.width / 2, y: source.y + source.height / 2 },
          { x: target.x + target.width / 2, y: target.y + target.height / 2 },
        ]
      }
    }

    result.set(id, { kind: 'edge', points: points ?? null, sourceId: meta.sourceId, targetId: meta.targetId })
  })

  return result
}
