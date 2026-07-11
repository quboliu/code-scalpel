import { isDrawioMxXml } from './drawioSource'
import { normalizeExcalidrawElements } from './excalidrawNormalize'
import type { FileType } from './store'

type JsonRecord = Record<string, unknown>

function stripFence(value: string): string {
  const trimmed = value.trim()
  const fenced = trimmed.match(/^```[\w-]*\s*([\s\S]*?)\s*```$/)
  return fenced ? fenced[1].trim() : trimmed
}

function firstXmlStart(value: string): string {
  const xml = stripFence(value)
  const start = xml.search(/<mx(?:file|GraphModel)(?:\s|>)/i)
  return start >= 0 ? xml.slice(start).trim() : xml
}

function isWellFormedXml(value: string): boolean {
  if (typeof DOMParser === 'undefined') return true
  const doc = new DOMParser().parseFromString(value, 'application/xml')
  return doc.getElementsByTagName('parsererror').length === 0
}

export function isMxCellXmlComplete(value: string): boolean {
  const xml = firstXmlStart(value)
  const lastCell = xml.toLowerCase().lastIndexOf('<mxcell')
  if (lastCell < 0) return isDrawioMxXml(xml) && /<\/(?:mxfile|mxGraphModel)>\s*$/i.test(xml) && isWellFormedXml(xml)
  const suffix = xml.slice(lastCell)
  if (/^<mxCell\b[^>]*\/>\s*(<\/[A-Za-z_][\w:.-]*>\s*)*$/is.test(suffix)) return true
  return /^<mxCell\b[^>]*>[\s\S]*?<\/mxCell>\s*(<\/[A-Za-z_][\w:.-]*>\s*)*$/is.test(suffix)
}

function closeOpenXmlTags(xml: string): string | null {
  const stack: string[] = []
  const tagRe = /<[^>]*>/g
  let match: RegExpExecArray | null
  while ((match = tagRe.exec(xml))) {
    const tag = match[0]
    if (/^<\?/.test(tag) || /^<!--/.test(tag) || /^<!\[CDATA\[/.test(tag) || /^<!DOCTYPE/i.test(tag)) continue
    const closing = tag.match(/^<\/\s*([A-Za-z_][\w:.-]*)/)
    if (closing) {
      const name = closing[1]
      const idx = stack.lastIndexOf(name)
      if (idx < 0) return null
      stack.splice(idx)
      continue
    }
    if (/\/>\s*$/.test(tag)) continue
    const opening = tag.match(/^<\s*([A-Za-z_][\w:.-]*)/)
    if (opening) stack.push(opening[1])
  }

  const lastOpen = xml.lastIndexOf('<')
  const lastClose = xml.lastIndexOf('>')
  if (lastOpen > lastClose) return null
  return xml + stack.reverse().map((tag) => `</${tag}>`).join('')
}

export function renderableDrawioSnapshot(value: string): string | null {
  const xml = firstXmlStart(value)
  if (!isDrawioMxXml(xml) || !isMxCellXmlComplete(xml)) return null
  if (/<\/(?:mxfile|mxGraphModel)>\s*$/i.test(xml) && isWellFormedXml(xml)) return xml
  const repaired = closeOpenXmlTags(xml)
  if (!repaired || !isDrawioMxXml(repaired) || !isWellFormedXml(repaired)) return null
  return repaired
}

function jsonSlice(value: string): string {
  const clean = stripFence(value)
  const start = clean.indexOf('{')
  if (start < 0) return clean
  const end = clean.lastIndexOf('}')
  return clean.slice(start, end >= start ? end + 1 : undefined).trim()
}

function tryParseScene(value: string): JsonRecord | null {
  try {
    const parsed = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as JsonRecord).elements)) return null
    return parsed as JsonRecord
  } catch {
    return null
  }
}

function closeJsonCandidate(value: string): string | null {
  const src = jsonSlice(value)
  if (!src) return null
  const stack: string[] = []
  let inString = false
  let escaped = false

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') stack.push('}')
    else if (ch === '[') stack.push(']')
    else if (ch === '}' || ch === ']') {
      if (stack.pop() !== ch) return null
    }
  }

  return src + (inString ? '"' : '') + stack.reverse().join('')
}

export function renderableExcalidrawSnapshot(value: string): string | null {
  const clean = jsonSlice(value)
  const direct = tryParseScene(clean)
  if (direct) return JSON.stringify(normalizeScene(direct))
  const repaired = closeJsonCandidate(clean)
  if (!repaired) return null
  const parsed = tryParseScene(repaired)
  return parsed ? JSON.stringify(normalizeScene(parsed)) : null
}

// 写入防线：AI 产物落画布/落库前做坐标规范化——绑定箭头缺 x/y（LLM 系统性
// 省略）会让 Excalidraw 视口算出 NaN，画布整体崩空白（真缺陷：postgresql
// 索引架构图一例，11 条箭头全缺 x/y 一路入库）。
function normalizeScene(scene: JsonRecord): JsonRecord {
  if (Array.isArray(scene.elements)) {
    scene.elements = normalizeExcalidrawElements(scene.elements as unknown[]).elements
  }
  return scene
}

export function renderableStreamingSnapshot(engine: FileType, value: string): string | null {
  if (engine === 'drawio') return renderableDrawioSnapshot(value)
  if (engine === 'excalidraw') return renderableExcalidrawSnapshot(value)
  return value
}
