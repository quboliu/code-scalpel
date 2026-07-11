'use client'

import { PencilLine } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from '@/components/draw/engines/types'
import { ExcalidrawCanvas } from '@/components/draw/canvas/ExcalidrawCanvas'
import { deserializeExcalidraw, serializeExcalidraw, parseExcalidrawStrict } from '@/components/draw/engines/excalidraw-serde'
import { ENGINE_PROMPTS } from '@/components/draw/engines/prompts'

const DEFAULT_SOURCE = JSON.stringify(
    {
        elements: [],
        appState: { viewBackgroundColor: '#ffffff' },
    },
    null,
    2,
)

const PROMPTS = ENGINE_PROMPTS.excalidraw!

async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    if (format !== 'svg') {
        throw new Error(`Excalidraw ${format} export not implemented in Phase 1`)
    }
    // 导出走严格解析：source 不合法时直接报错，不应把畸形 JSON 容错成空场景导出。
    const data = parseExcalidrawStrict(source)
    if (!data) throw new Error('Invalid Excalidraw source')
    const mod = await import('@excalidraw/excalidraw')
    const svg = await (mod as unknown as { exportToSvg: (opts: unknown) => Promise<SVGSVGElement> }).exportToSvg({
        elements: data.elements,
        appState: { ...(data.appState ?? {}), exportEmbedScene: false },
        files: null,
    })
    const xml = new XMLSerializer().serializeToString(svg)
    return new Blob([xml], { type: 'image/svg+xml' })
}

export const excalidrawAdapter: EngineAdapter = {
    id: 'excalidraw',
    name: 'Excalidraw',
    kind: 'canvas',

    sourceFormat: 'json',
    monacoLanguage: 'json',
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current Excalidraw scene (JSON)',

    validate: (source) => {
        // 校验走严格解析：编辑器需要如实反馈 JSON 是否合法，不做容错修复。
        const data = parseExcalidrawStrict(source)
        if (data === null) return [{ line: 0, message: 'Invalid JSON' }]
        return null
    },

    CanvasComponent: ExcalidrawCanvas,
    serialize: serializeExcalidraw,
    deserialize: deserializeExcalidraw,

    export: exportFn,

    aiMeta: {
        systemPrompt: PROMPTS.systemPrompt,
        supportedDiagramTypes: PROMPTS.supportedDiagramTypes,
        postprocess: PROMPTS.postprocess,
        modifyPromptTemplate: PROMPTS.modifyPromptTemplate,
    },

    icon: PencilLine,
}
