import type React from 'react'

export type EngineId =
    | 'mermaid'
    | 'graphviz'
    | 'd2'
    | 'plantuml'
    | 'markmap'
    | 'excalidraw'
    | 'drawio'

export type EngineKind = 'code' | 'canvas'

export type SourceFormat =
    | 'mermaid'
    | 'plantuml'
    | 'dot'
    | 'd2'
    | 'markdown'
    | 'json'
    | 'xml'

export type ExportFormat = 'svg' | 'png' | 'pdf'

export interface ValidationIssue {
    line: number
    message: string
}

export interface CanvasComponentProps {
    initialData: unknown
    onChange: (data: unknown) => void
    apiRef?: React.MutableRefObject<CanvasImperativeApi | null>
}

export interface CanvasImperativeApi {
    updateFromSource: (source: string) => void
}

export interface EngineAiMeta {
    systemPrompt: string
    supportedDiagramTypes: string[]
    postprocess?(raw: string): string
    modifyPromptTemplate: string
}

export interface EngineAdapter {
    id: EngineId
    name: string
    kind: EngineKind

    sourceFormat: SourceFormat
    monacoLanguage: string
    defaultSource: string
    sourceContextLabel: string

    validate?(source: string): ValidationIssue[] | null

    renderClient?(source: string): Promise<string>
    /** 走服务端渲染 /api/draw/render；Phase 3 仅 plantuml；Phase 4+ 可加 'kroki' / 'd2-renderer' 等 */
    renderServer?: 'plantuml-server' | 'kroki' | 'd2-renderer'

    CanvasComponent?: React.ComponentType<CanvasComponentProps>

    serialize?(data: unknown): string
    deserialize?(source: string): unknown | null

    export(source: string, format: ExportFormat): Promise<Blob>

    aiMeta: EngineAiMeta

    icon: React.ComponentType<{ className?: string }>
}
