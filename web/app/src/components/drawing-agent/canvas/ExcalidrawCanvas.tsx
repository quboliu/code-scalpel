'use client'

import { useCallback, useEffect, useState } from 'react'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { useDrawingStore } from '../store/drawing-store'
import { useSyncEngine } from '../store/sync-engine'

export function ExcalidrawCanvas() {
    const [Comp, setComp] = useState<React.ComponentType<any> | null>(null)

    const {
        elements,
        setElements,
        setAppState,
        setSelectedElementIds,
        setExcalidrawAPI,
        isSyncing,
    } = useDrawingStore()

    const { debouncedSyncCanvasToCode } = useSyncEngine()

    // Dynamic import — Excalidraw does not support SSR
    useEffect(() => {
        import('@excalidraw/excalidraw').then((mod) => {
            setComp(() => mod.Excalidraw)
        })
    }, [])

    const handleChange = useCallback(
        (els: readonly ExcalidrawElement[]) => {
            // Skip if currently syncing from another source
            if (isSyncing) return

            setElements(els, 'canvas')
            debouncedSyncCanvasToCode(els)
        },
        [isSyncing, setElements, debouncedSyncCanvasToCode],
    )

    const handleAppStateChange = useCallback(
        (appState: any) => {
            setAppState(appState)

            // Track selected elements
            const selectedIds = Object.keys(appState.selectedElementIds || {}).filter(
                (id) => appState.selectedElementIds[id],
            )
            setSelectedElementIds(selectedIds)
        },
        [setAppState, setSelectedElementIds],
    )

    if (!Comp) {
        return (
            <div className="flex h-full items-center justify-center bg-white">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
        )
    }

    return (
        <div className="h-full w-full">
            <Comp
                excalidrawAPI={(api: ExcalidrawImperativeAPI) => setExcalidrawAPI(api)}
                initialData={{
                    elements: elements as ExcalidrawElement[],
                    appState: {
                        viewBackgroundColor: '#ffffff',
                        currentItemFontFamily: 1,
                    },
                }}
                onChange={handleChange}
                onPointerUpdate={() => {}}
                UIOptions={{
                    canvasActions: {
                        changeViewBackgroundColor: true,
                        clearCanvas: true,
                        export: { saveFileToDisk: true },
                        loadScene: true,
                        saveToActiveFile: false,
                        toggleTheme: true,
                    },
                }}
                theme="light"
            />
        </div>
    )
}
