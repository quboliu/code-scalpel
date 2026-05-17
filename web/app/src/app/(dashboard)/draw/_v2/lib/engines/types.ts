import type React from 'react'

export type EngineId =
    | 'mermaid'
    | 'graphviz'
    | 'd2'
    | 'plantuml'
    | 'excalidraw'
    | 'drawio'

export type EngineKind = 'code' | 'canvas'

export type SourceFormat =
    | 'mermaid'
    | 'plantuml'
    | 'dot'
    | 'd2'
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
    renderServer?: 'kroki'

    CanvasComponent?: React.ComponentType<CanvasComponentProps>

    serialize?(data: unknown): string
    deserialize?(source: string): unknown | null

    export(source: string, format: ExportFormat): Promise<Blob>

    aiMeta: EngineAiMeta

    icon: React.ComponentType<{ className?: string }>
}
