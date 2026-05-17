'use client'

import { useCallback, useEffect, useRef } from 'react'
import Editor from '@monaco-editor/react'
import { useDrawingStore } from '../store/drawing-store'
import { useSyncEngine } from '../store/sync-engine'
import type { DiagramFormat } from '@/app/(dashboard)/draw/_legacy/lib/drawing/types'

const FORMAT_LANGUAGE_MAP: Record<DiagramFormat, string> = {
    mermaid: 'markdown',
    d2: 'plaintext',
    'excalidraw-json': 'json',
}

const FORMAT_LABELS: Record<DiagramFormat, string> = {
    mermaid: 'Mermaid',
    d2: 'D2',
    'excalidraw-json': 'JSON',
}

export function DiagramCodeEditor() {
    const { code, format, setCode, setFormat, isSyncing } = useDrawingStore()
    const { debouncedSyncCodeToCanvas } = useSyncEngine()
    const isInternalUpdate = useRef(false)

    const handleCodeChange = useCallback(
        (value: string | undefined) => {
            if (!value || isInternalUpdate.current) return
            setCode(value)
            debouncedSyncCodeToCanvas(value, 800)
        },
        [setCode, debouncedSyncCodeToCanvas],
    )

    // When syncing from canvas, mark as internal update to prevent feedback loop
    useEffect(() => {
        if (isSyncing) {
            isInternalUpdate.current = true
            const timer = setTimeout(() => {
                isInternalUpdate.current = false
            }, 100)
            return () => clearTimeout(timer)
        }
    }, [isSyncing, code])

    const handleFormatChange = useCallback(
        (newFormat: DiagramFormat) => {
            setFormat(newFormat)
        },
        [setFormat],
    )

    return (
        <div className="flex h-full flex-col border-l border-border">
            {/* Format selector */}
            <div className="flex items-center gap-1 border-b border-border bg-muted/30 px-3 py-1.5">
                <span className="mr-2 text-xs font-medium text-muted-foreground">Format:</span>
                {(Object.keys(FORMAT_LABELS) as DiagramFormat[]).map((f) => (
                    <button
                        key={f}
                        onClick={() => handleFormatChange(f)}
                        className={`rounded px-2 py-0.5 text-xs transition-colors ${
                            format === f
                                ? 'bg-foreground text-background'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                    >
                        {FORMAT_LABELS[f]}
                    </button>
                ))}
            </div>

            {/* Editor */}
            <div className="flex-1">
                <Editor
                    height="100%"
                    language={FORMAT_LANGUAGE_MAP[format]}
                    value={code}
                    onChange={handleCodeChange}
                    theme="vs-light"
                    options={{
                        minimap: { enabled: false },
                        fontSize: 13,
                        lineNumbers: 'on',
                        wordWrap: 'on',
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                        tabSize: 4,
                        padding: { top: 8 },
                    }}
                />
            </div>
        </div>
    )
}
