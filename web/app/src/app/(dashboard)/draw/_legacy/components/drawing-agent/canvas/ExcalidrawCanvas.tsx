'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useDrawingStore } from '../store/drawing-store'
import { useSyncEngine } from '../store/sync-engine'

// Error boundary to catch Excalidraw runtime errors
class ExcalidrawErrorBoundary extends React.Component<
    { children: React.ReactNode },
    { error: Error | null }
> {
    constructor(props: { children: React.ReactNode }) {
        super(props)
        this.state = { error: null }
    }
    static getDerivedStateFromError(error: Error) {
        return { error }
    }
    render() {
        if (this.state.error) {
            return (
                <div className="flex h-full flex-col items-center justify-center gap-2 bg-white p-4">
                    <p className="text-sm font-medium text-destructive">Canvas Error</p>
                    <p className="max-w-md text-center text-xs text-muted-foreground">
                        {this.state.error.message}
                    </p>
                    <button
                        onClick={() => this.setState({ error: null })}
                        className="mt-2 rounded bg-foreground px-3 py-1 text-xs text-background"
                    >
                        Retry
                    </button>
                </div>
            )
        }
        return this.props.children
    }
}

function ExcalidrawInner() {
    const [ExcalidrawComp, setExcalidrawComp] = useState<React.ComponentType<any> | null>(null)
    const isUpdatingFromCode = useRef(false)

    const {
        setElements,
        setAppState,
        setSelectedElementIds,
        setExcalidrawAPI,
        isSyncing,
    } = useDrawingStore()

    const { debouncedSyncCanvasToCode } = useSyncEngine()

    useEffect(() => {
        let cancelled = false
        import('@excalidraw/excalidraw').then((mod) => {
            if (!cancelled) setExcalidrawComp(() => mod.Excalidraw)
        }).catch((err) => {
            console.error('Failed to load Excalidraw:', err)
        })
        return () => { cancelled = true }
    }, [])

    const handleChange = useCallback(
        (elements: readonly any[], appState: any) => {
            if (isSyncing) return

            setElements(elements as any, 'canvas')
            debouncedSyncCanvasToCode(elements as any)

            // Track selected elements from appState
            if (appState?.selectedElementIds) {
                const selectedIds = Object.keys(appState.selectedElementIds).filter(
                    (id: string) => appState.selectedElementIds[id],
                )
                setSelectedElementIds(selectedIds)
            }
        },
        [isSyncing, setElements, debouncedSyncCanvasToCode, setSelectedElementIds],
    )

    if (!ExcalidrawComp) {
        return (
            <div className="flex h-full items-center justify-center bg-white">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
        )
    }

    return (
        <div className="h-full w-full">
            <ExcalidrawComp
                excalidrawAPI={(api: any) => setExcalidrawAPI(api)}
                onChange={handleChange}
                theme="light"
            />
        </div>
    )
}

export function ExcalidrawCanvas() {
    return (
        <ExcalidrawErrorBoundary>
            <ExcalidrawInner />
        </ExcalidrawErrorBoundary>
    )
}
