'use client'

import { Workflow } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from '@/components/draw/engines/types'
import { ENGINE_PROMPTS } from '@/components/draw/engines/prompts'
import { DrawIoCanvas } from '@/components/draw/canvas/DrawIoCanvas'

const DEFAULT_SOURCE = `<mxGraphModel dx="800" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="850" pageHeight="1100" math="0" shadow="0">
  <root>
    <mxCell id="0" />
    <mxCell id="1" parent="0" />
    <mxCell id="2" value="开始" style="ellipse;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
      <mxGeometry x="120" y="80" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="3" value="处理" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
      <mxGeometry x="120" y="200" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="4" value="结束" style="ellipse;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;" vertex="1" parent="1">
      <mxGeometry x="120" y="320" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="5" style="endArrow=classic;html=1;" edge="1" parent="1" source="2" target="3">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
    <mxCell id="6" style="endArrow=classic;html=1;" edge="1" parent="1" source="3" target="4">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  </root>
</mxGraphModel>`

const PROMPTS = ENGINE_PROMPTS.drawio!

/** Draw.io 走 iframe + PostMessage 协议；没有客户端渲染 / 服务端渲染需求 */
async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    // Phase 2 不实现 export；export 在 Phase 4 通过 iframe action='export' 协议完成
    throw new Error(`Draw.io ${format} export not implemented in Phase 2 (use Draw.io 内置 export)`)
}

/** source string → 画布 initialData（drawio 直接用字符串）*/
function deserialize(source: string): unknown {
    return source
}
/** 画布 onChange data → source string */
function serialize(data: unknown): string {
    if (typeof data === 'string') return data
    if (data && typeof data === 'object' && typeof (data as { xml?: unknown }).xml === 'string') {
        return (data as { xml: string }).xml
    }
    return ''
}

export const drawioAdapter: EngineAdapter = {
    id: 'drawio',
    name: 'Draw.io',
    kind: 'canvas',

    sourceFormat: 'xml',
    monacoLanguage: 'xml',
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current Draw.io mxGraphModel XML',

    validate: (source) => {
        if (!source.trim()) return [{ line: 0, message: '源码为空' }]
        if (!/<mxGraphModel\b/.test(source)) {
            return [{ line: 0, message: 'XML 必须包含 <mxGraphModel> 根节点' }]
        }
        return null
    },

    CanvasComponent: DrawIoCanvas,
    serialize,
    deserialize,

    export: exportFn,

    aiMeta: {
        systemPrompt: PROMPTS.systemPrompt,
        supportedDiagramTypes: PROMPTS.supportedDiagramTypes,
        postprocess: PROMPTS.postprocess,
        modifyPromptTemplate: PROMPTS.modifyPromptTemplate,
    },

    icon: Workflow,
}
