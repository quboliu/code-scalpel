import { describe, expect, it } from 'vitest'

import {
  isMxCellXmlComplete,
  renderableDrawioSnapshot,
  renderableExcalidrawSnapshot,
  renderableStreamingSnapshot,
} from './streamingSnapshot'

describe('streaming drawio snapshots', () => {
  it('accepts complete mxXML', () => {
    const xml = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>'

    expect(isMxCellXmlComplete(xml)).toBe(true)
    expect(renderableDrawioSnapshot(xml)).toBe(xml)
  })

  it('rejects an incomplete mxCell tag', () => {
    const xml = '<mxGraphModel><root><mxCell id="0"/><mxCell id="2" value="Planner"'

    expect(isMxCellXmlComplete(xml)).toBe(false)
    expect(renderableDrawioSnapshot(xml)).toBeNull()
  })

  it('auto-closes open containers after a complete streamed cell', () => {
    const xml = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" value="Planner" vertex="1"/>'

    expect(renderableDrawioSnapshot(xml)).toBe(
      '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" value="Planner" vertex="1"/></root></mxGraphModel>',
    )
  })
})

describe('streaming excalidraw snapshots', () => {
  it('accepts complete excalidraw JSON', () => {
    const json = '{"type":"excalidraw","elements":[{"id":"a","type":"rectangle","x":0,"y":0,"width":10,"height":10}],"appState":{}}'

    expect(JSON.parse(renderableExcalidrawSnapshot(json) || '').elements[0].id).toBe('a')
  })

  it('rejects a partial JSON value that cannot be safely repaired', () => {
    expect(renderableExcalidrawSnapshot('{"type":"excalidraw","elements":[{"id":')).toBeNull()
  })

  it('repairs markdown fences and missing closing containers', () => {
    const json = '```json\n{"type":"excalidraw","elements":[{"id":"a","type":"text","text":"Hello","x":0,"y":0,"width":10,"height":10}],"appState":{}'
    const snapshot = renderableExcalidrawSnapshot(json)

    expect(snapshot).not.toBeNull()
    expect(JSON.parse(snapshot || '').elements[0].text).toBe('Hello')
  })

  it('treats source-backed diagram DSL as renderable per chunk', () => {
    expect(renderableStreamingSnapshot('mermaid', 'graph TD\nA-->B')).toBe('graph TD\nA-->B')
  })
})
