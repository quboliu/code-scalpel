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
  throw new Error('Refusing to save Draw.io content that is not mxXML.')
}

export function drawioSourceIssue(value: string): string | null {
  if (!value.trim() || isDrawioMxXml(value)) return null
  if (/^data:image\//i.test(value.trim())) return 'The current Draw.io source is an image data URL, not editable mxXML.'
  return 'The current Draw.io source is not editable mxXML.'
}
