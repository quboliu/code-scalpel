export const EMPTY_DRAWIO_XML =
  '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>'

function stripXmlPreamble(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^<\?xml[\s\S]*?\?>\s*/i, '')
}

export function isDrawioMxXml(value: string | null | undefined): boolean {
  if (!value) return false
  const body = stripXmlPreamble(value)
  return /^<mxfile(?:\s|>)/i.test(body) || /^<mxGraphModel(?:\s|>)/i.test(body)
}

export function coerceDrawioSourceForSave(value: string): string {
  if (!value.trim()) return EMPTY_DRAWIO_XML
  if (isDrawioMxXml(value)) return value
  throw new Error('拒绝保存 Draw.io 非 mxXML 内容')
}

export function drawioSourceIssue(value: string): string | null {
  if (!value.trim() || isDrawioMxXml(value)) return null
  if (/^data:image\//i.test(value.trim())) return '当前 Draw.io 源码是图片 data URL，不是可编辑的 mxXML。'
  return '当前 Draw.io 源码不是可编辑的 mxXML。'
}
