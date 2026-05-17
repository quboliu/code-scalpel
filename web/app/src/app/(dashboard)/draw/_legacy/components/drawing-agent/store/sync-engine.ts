import { useCallback, useRef } from 'react'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import { useDrawingStore } from './drawing-store'
import { excalidrawToMermaid, canConvertToMermaid } from '@/app/(dashboard)/draw/_legacy/lib/drawing/excalidraw-to-mermaid'
import type { EditMode } from '@/app/(dashboard)/draw/_legacy/lib/drawing/types'

/**
 * Sync engine: coordinates bidirectional sync between code editor and canvas.
 * Uses debounce + source-lock to prevent circular updates.
 */
export function useSyncEngine() {
    const codeToCanvasTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const canvasToCodeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const syncLock = useRef<EditMode | null>(null)

    const {
        setElements,
        setCode,
        setIsSyncing,
        excalidrawAPI,
        format,
    } = useDrawingStore()

    /**
     * Convert Mermaid/D2/JSON code to Excalidraw elements and update the canvas.
     */
    const syncCodeToCanvas = useCallback(async (code: string) => {
        if (!code.trim() || syncLock.current === 'canvas') return

        syncLock.current = 'code'
        setIsSyncing(true)
        try {
            if (format === 'mermaid') {
                const { parseMermaidToExcalidraw } = await import('@excalidraw/mermaid-to-excalidraw')
                const { convertToExcalidrawElements } = await import('@excalidraw/excalidraw')
                const { elements } = await parseMermaidToExcalidraw(code)
                const excalidrawElements = convertToExcalidrawElements(elements)
                setElements(excalidrawElements, 'code')

                if (excalidrawAPI) {
                    excalidrawAPI.updateScene({ elements: excalidrawElements })
                    excalidrawAPI.scrollToContent(excalidrawElements, { fitToViewport: true })
                }
            } else if (format === 'excalidraw-json') {
                try {
                    const parsed = JSON.parse(code)
                    if (Array.isArray(parsed.elements)) {
                        setElements(parsed.elements, 'code')
                        if (excalidrawAPI) {
                            excalidrawAPI.updateScene({ elements: parsed.elements })
                        }
                    }
                } catch {
                    // Invalid JSON — ignore
                }
            }
        } catch {
            // Mermaid parse error — expected during typing
        } finally {
            setIsSyncing(false)
            syncLock.current = null
        }
    }, [format, excalidrawAPI, setElements, setIsSyncing])

    /**
     * Convert Excalidraw elements back to code (Mermaid or JSON).
     */
    const syncCanvasToCode = useCallback((elements: readonly ExcalidrawElement[]) => {
        if (syncLock.current === 'code') return

        syncLock.current = 'canvas'
        try {
            const { format: currentFormat } = useDrawingStore.getState()

            if (currentFormat === 'mermaid') {
                if (canConvertToMermaid(elements)) {
                    const mermaid = excalidrawToMermaid(elements)
                    setCode(mermaid)
                }
            } else if (currentFormat === 'excalidraw-json') {
                const activeElements = elements.filter((el) => !el.isDeleted)
                const json = JSON.stringify({ elements: activeElements }, null, 2)
                setCode(json)
            }
        } finally {
            syncLock.current = null
        }
    }, [setCode])

    /**
     * Debounced code-to-canvas sync.
     */
    const debouncedSyncCodeToCanvas = useCallback((code: string, delayMs = 800) => {
        if (codeToCanvasTimer.current) clearTimeout(codeToCanvasTimer.current)
        codeToCanvasTimer.current = setTimeout(() => {
            void syncCodeToCanvas(code)
        }, delayMs)
    }, [syncCodeToCanvas])

    /**
     * Debounced canvas-to-code sync. Uses a longer delay to avoid
     * excessive Mermaid regeneration during drag operations.
     */
    const debouncedSyncCanvasToCode = useCallback((elements: readonly ExcalidrawElement[], delayMs = 1000) => {
        if (canvasToCodeTimer.current) clearTimeout(canvasToCodeTimer.current)
        canvasToCodeTimer.current = setTimeout(() => {
            syncCanvasToCode(elements)
        }, delayMs)
    }, [syncCanvasToCode])

    return {
        syncCodeToCanvas,
        syncCanvasToCode,
        debouncedSyncCodeToCanvas,
        debouncedSyncCanvasToCode,
    }
}
