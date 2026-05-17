import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types'

export type DiagramFormat = 'mermaid' | 'd2' | 'excalidraw-json'

export type EditMode = 'canvas' | 'code' | 'properties' | 'chat'

export interface DiagramState {
    elements: readonly ExcalidrawElement[]
    appState: Partial<AppState>
    files: BinaryFiles
    code: string
    format: DiagramFormat
    selectedElementIds: string[]
}

export interface SyncOptions {
    source: EditMode
    debounceMs?: number
}

export interface ChatMessage {
    id: string
    role: 'user' | 'assistant' | 'system'
    content: string
    timestamp: number
    diagramSnapshot?: string
}

export interface ElementProperties {
    id: string
    type: string
    x: number
    y: number
    width: number
    height: number
    strokeColor: string
    backgroundColor: string
    fillStyle: string
    strokeWidth: number
    roughness: number
    opacity: number
    fontSize?: number
    fontFamily?: number
    textAlign?: string
    text?: string
}
