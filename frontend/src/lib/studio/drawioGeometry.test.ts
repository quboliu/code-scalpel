import { describe, expect, it } from 'vitest'

import { parseDrawioGeometry } from './drawioGeometry'

describe('parseDrawioGeometry', () => {
  it('parses top-level vertex geometry as absolute coordinates', () => {
    const xml = `<mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="n1" vertex="1" parent="1"><mxGeometry x="32" y="32" width="97.2" height="43.2" as="geometry"/></mxCell>
    </root></mxGraphModel>`

    const geometry = parseDrawioGeometry(xml)
    expect(geometry.get('n1')).toEqual({ kind: 'vertex', x: 32, y: 32, width: 97.2, height: 43.2 })
  })

  it('resolves nested/grouped vertex geometry by summing parent offsets', () => {
    const xml = `<mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="grp" vertex="1" style="group;" parent="1"><mxGeometry x="100" y="200" width="300" height="150" as="geometry"/></mxCell>
      <mxCell id="child" vertex="1" parent="grp"><mxGeometry x="10" y="20" width="50" height="30" as="geometry"/></mxCell>
    </root></mxGraphModel>`

    const geometry = parseDrawioGeometry(xml)
    // child is at (10,20) relative to grp, whose own absolute origin is (100,200) ->
    // absolute child origin = (110, 220).
    expect(geometry.get('child')).toEqual({ kind: 'vertex', x: 110, y: 220, width: 50, height: 30 })
  })

  it('resolves multiple nested group offsets and grouped edge waypoints', () => {
    const xml = `<mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="outer" vertex="1" style="group;" parent="1"><mxGeometry x="100" y="200" width="300" height="200" as="geometry"/></mxCell>
      <mxCell id="inner" vertex="1" style="group;" parent="outer"><mxGeometry x="25" y="35" width="200" height="120" as="geometry"/></mxCell>
      <mxCell id="child" vertex="1" parent="inner"><mxGeometry x="10" y="20" width="50" height="30" as="geometry"/></mxCell>
      <mxCell id="edge-in-group" edge="1" parent="inner">
        <mxGeometry relative="1" as="geometry">
          <Array as="points">
            <mxPoint x="1" y="2"/>
            <mxPoint x="11" y="12"/>
          </Array>
        </mxGeometry>
      </mxCell>
    </root></mxGraphModel>`

    const geometry = parseDrawioGeometry(xml)
    expect(geometry.get('child')).toEqual({ kind: 'vertex', x: 135, y: 255, width: 50, height: 30 })
    expect(geometry.get('edge-in-group')).toMatchObject({
      kind: 'edge',
      points: [
        { x: 126, y: 237 },
        { x: 136, y: 247 },
      ],
    })
  })

  it('parses explicit edge waypoints as an absolute polyline', () => {
    const xml = `<mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="n1" vertex="1" parent="1"><mxGeometry x="0" y="0" width="10" height="10" as="geometry"/></mxCell>
      <mxCell id="n2" vertex="1" parent="1"><mxGeometry x="200" y="0" width="10" height="10" as="geometry"/></mxCell>
      <mxCell id="e1" edge="1" parent="1" source="n1" target="n2">
        <mxGeometry relative="1" as="geometry">
          <Array as="points">
            <mxPoint x="80.6" y="75.58"/>
            <mxPoint x="80.6" y="130.59"/>
          </Array>
        </mxGeometry>
      </mxCell>
    </root></mxGraphModel>`

    const geometry = parseDrawioGeometry(xml)
    expect(geometry.get('e1')).toEqual({
      kind: 'edge',
      points: [
        { x: 80.6, y: 75.58 },
        { x: 80.6, y: 130.59 },
      ],
      sourceId: 'n1',
      targetId: 'n2',
    })
  })

  it('falls back to a straight source-target center line when an edge has no explicit points', () => {
    const xml = `<mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="n1" vertex="1" parent="1"><mxGeometry x="0" y="0" width="20" height="10" as="geometry"/></mxCell>
      <mxCell id="n2" vertex="1" parent="1"><mxGeometry x="100" y="0" width="20" height="10" as="geometry"/></mxCell>
      <mxCell id="e1" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry"/></mxCell>
    </root></mxGraphModel>`

    const geometry = parseDrawioGeometry(xml)
    expect(geometry.get('e1')).toEqual({
      kind: 'edge',
      points: [
        { x: 10, y: 5 },
        { x: 110, y: 5 },
      ],
      sourceId: 'n1',
      targetId: 'n2',
    })
  })

  it('keeps dangling edges without source, target, or waypoints as non-hittable geometry', () => {
    const xml = `<mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="dangling" edge="1" parent="1"><mxGeometry relative="1" as="geometry"/></mxCell>
    </root></mxGraphModel>`

    const geometry = parseDrawioGeometry(xml)
    expect(geometry.get('dangling')).toEqual({ kind: 'edge', points: null, sourceId: null, targetId: null })
  })

  it('returns an empty map for unparsable XML', () => {
    expect(parseDrawioGeometry('not xml').size).toBe(0)
    expect(parseDrawioGeometry('').size).toBe(0)
  })
})
