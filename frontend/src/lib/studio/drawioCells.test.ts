import { describe, expect, it } from 'vitest'

import { parseDrawioCells } from './drawioCells'

const xml = `<mxfile><diagram><mxGraphModel><root>
  <mxCell id="0"/>
  <mxCell id="1" parent="0"/>
  <mxCell id="opt" value="Optimizer&lt;br&gt;&lt;b&gt;Core&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1"/>
  <mxCell id="edge-1" value="routes &amp;amp; retries" edge="1" parent="1" source="opt" target="exe"/>
  <mxCell id="grp" value="Group &lt;i&gt;A&lt;/i&gt;" style="group;html=1;" vertex="1" parent="1"/>
  <mxCell id="child" value="Child" vertex="1" parent="grp"/>
  <mxCell id="empty" value="" vertex="1" parent="1"/>
</root></mxGraphModel></diagram></mxfile>`

describe('parseDrawioCells', () => {
  it('parses vertex, edge, group, html label, and empty value cells', () => {
    const cells = parseDrawioCells(xml)

    expect(cells.has('0')).toBe(false)
    expect(cells.has('1')).toBe(false)
    expect(cells.get('opt')).toEqual({ label: 'Optimizer Core', kind: 'vertex' })
    expect(cells.get('edge-1')).toEqual({ label: 'routes & retries', kind: 'edge' })
    expect(cells.get('grp')).toEqual({ label: 'Group A', kind: 'group' })
    expect(cells.get('empty')).toEqual({ label: '', kind: 'vertex' })
  })
})
