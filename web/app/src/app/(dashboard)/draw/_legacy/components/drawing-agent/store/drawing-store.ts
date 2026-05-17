import { create } from 'zustand'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { AppState, BinaryFiles, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { DiagramFormat, EditMode, ChatMessage, ElementProperties } from '@/app/(dashboard)/draw/_legacy/lib/drawing/types'

interface DrawingState {
    // Canvas state
    elements: readonly ExcalidrawElement[]
    appState: Partial<AppState>
    files: BinaryFiles

    // Code state
    code: string
    format: DiagramFormat

    // Selection
    selectedElementIds: string[]

    // Sync control
    activeEditMode: EditMode | null
    isSyncing: boolean

    // Chat
    chatMessages: ChatMessage[]
    isChatLoading: boolean

    // Excalidraw API ref
    excalidrawAPI: ExcalidrawImperativeAPI | null

    // Actions
    setElements: (elements: readonly ExcalidrawElement[], source: EditMode) => void
    setAppState: (appState: Partial<AppState>) => void
    setFiles: (files: BinaryFiles) => void
    setCode: (code: string) => void
    setFormat: (format: DiagramFormat) => void
    setSelectedElementIds: (ids: string[]) => void
    setActiveEditMode: (mode: EditMode | null) => void
    setIsSyncing: (syncing: boolean) => void
    setExcalidrawAPI: (api: ExcalidrawImperativeAPI | null) => void
    updateElementProperties: (id: string, props: Partial<ElementProperties>) => void
    addChatMessage: (message: ChatMessage) => void
    setChatLoading: (loading: boolean) => void
    resetDiagram: () => void
}

const DEFAULT_MERMAID = `graph TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Action 1]
    B -->|No| D[Action 2]
    C --> E[End]
    D --> E`

export const useDrawingStore = create<DrawingState>()((set, get) => ({
    elements: [],
    appState: {},
    files: {},
    code: DEFAULT_MERMAID,
    format: 'mermaid',
    selectedElementIds: [],
    activeEditMode: null,
    isSyncing: false,
    chatMessages: [],
    isChatLoading: false,
    excalidrawAPI: null,

    setElements: (elements, source) => {
        set({ elements, activeEditMode: source })
    },

    setAppState: (appState) => {
        set({ appState })
    },

    setFiles: (files) => {
        set({ files })
    },

    setCode: (code) => {
        set({ code })
    },

    setFormat: (format) => {
        set({ format })
    },

    setSelectedElementIds: (ids) => {
        set({ selectedElementIds: ids })
    },

    setActiveEditMode: (mode) => {
        set({ activeEditMode: mode })
    },

    setIsSyncing: (syncing) => {
        set({ isSyncing: syncing })
    },

    setExcalidrawAPI: (api) => {
        set({ excalidrawAPI: api })
    },

    updateElementProperties: (id, props) => {
        const { elements } = get()
        const updated = elements.map((el) => {
            if (el.id !== id) return el
            const mutable = { ...el } as Record<string, unknown>
            for (const [key, value] of Object.entries(props)) {
                if (key !== 'id' && key !== 'type') {
                    mutable[key] = value
                }
            }
            mutable.version = (el.version ?? 0) + 1
            return mutable as unknown as ExcalidrawElement
        })
        set({ elements: updated, activeEditMode: 'properties' })
    },

    addChatMessage: (message) => {
        set((state) => ({
            chatMessages: [...state.chatMessages, message],
        }))
    },

    setChatLoading: (loading) => {
        set({ isChatLoading: loading })
    },

    resetDiagram: () => {
        set({
            elements: [],
            appState: {},
            files: {},
            code: DEFAULT_MERMAID,
            selectedElementIds: [],
            chatMessages: [],
        })
    },
}))
