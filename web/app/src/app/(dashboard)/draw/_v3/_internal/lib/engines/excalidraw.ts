'use client'

import { PencilLine } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from './types'
import { ExcalidrawCanvas } from '../../components/canvas/ExcalidrawCanvas'
import { deserializeExcalidraw, serializeExcalidraw } from './excalidraw-serde'
import { ENGINE_PROMPTS } from './prompts'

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
    const data = deserializeExcalidraw(source)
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
        const data = deserializeExcalidraw(source)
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
