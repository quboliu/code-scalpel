'use client'

import { useEffect, useMemo, useState } from 'react'

import { DrawIoCanvas } from '@/app/(dashboard)/workbench/draw/components/canvas/DrawIoCanvas'
import { ExcalidrawCanvas } from '@/app/(dashboard)/workbench/draw/components/canvas/ExcalidrawCanvas'
import { CodeEditorPanel } from '@/app/(dashboard)/workbench/draw/components/CodeEditorPanel'
import { PreviewPanel } from '@/app/(dashboard)/workbench/draw/components/PreviewPanel'
import { getEngine, type RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import { SpaceErrorState } from '@/app/(dashboard)/codesets/[id]/space/_components/states/space-states'
import { normalizeDiagramSource, resolveSpaceDiagramState } from '../../_lib/diagram-adapter'

interface Props {
    projectId: string
    path: string
    // task 202605241200-space-ux-polish: graphviz is now routed through this
    // editor too (was a raw CodeEditorPanel before — no rendered preview).
    fileKind: 'drawio' | 'excalidraw' | 'd2' | 'graphviz'
    content: string
    draft: string
    setDraft: (next: string) => void
    itemId?: string
    readOnly?: boolean
}

function isValidXml(xml: string) {
    if (!xml.trim()) return false
    const parsed = new DOMParser().parseFromString(xml, 'text/xml')
    return parsed.getElementsByTagName('parsererror').length === 0
}

export function DiagramEditor({ path, fileKind, draft, setDraft, itemId }: Props) {
    // task 202605241200-space-ux-polish: default to rendered canvas for
    // every diagram kind (including d2). Users see the picture first; the
    // source toggle is for editing / debugging.
    const [view, setView] = useState<'canvas' | 'source'>('canvas')
    const [fitReq, setFitReq] = useState(0)
    const [resetReq, setResetReq] = useState(0)
    const [viewport, setViewport] = useState({ scale: 1, x: 0, y: 0 })

    const drawioValid = useMemo(() => {
        if (fileKind !== 'drawio') return true
        if (typeof DOMParser === 'undefined') return true
        if (typeof window === 'undefined') return true
        try {
            const initialDraft = draft.trim() ? draft : normalizeDiagramSource('drawio', '')
            return isValidXml(initialDraft)
        } catch {
            return false
        }
    }, [fileKind, draft])

    const drawioInitialDraft = draft.trim() ? draft : normalizeDiagramSource('drawio', '')

    const excalidrawState = useMemo(() => {
        if (fileKind !== 'excalidraw') return null
        try {
            const parsed = resolveSpaceDiagramState(fileKind, path, draft)
            if (!parsed.invalidSource.valid) return null
            return parsed
        } catch {
            return null
        }
    }, [fileKind, path, draft])

    // task 202605241200-space-ux-polish: pick the right engine adapter so
    // PreviewPanel below knows whether to render via @hpcc-js/wasm-graphviz
    // or the d2-wasm pipeline. drawio / excalidraw don't hit this branch
    // (they have dedicated canvas components above).
    const engineId: RegisteredEngineId = fileKind === 'graphviz' ? 'graphviz' : 'd2'
    const adapter = getEngine(engineId)

    useEffect(() => {
        // task 202605241200-space-ux-polish: keep parity with the initial
        // state — every diagram kind opens in canvas view.
        setView('canvas')
    }, [fileKind, path, itemId])

    const sourceLanguage = (() => {
        if (fileKind === 'drawio') return 'xml'
        if (fileKind === 'excalidraw') return 'json'
        if (fileKind === 'graphviz') return 'dot'
        return 'd2'
    })()
    const renderSource = (
        <CodeEditorPanel
            value={draft}
            language={sourceLanguage}
            onChange={setDraft}
        />
    )

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b border-border bg-background px-3 py-2 text-xs">
                <button
                    type="button"
                    className={`rounded px-2 py-1 ${view === 'canvas' ? 'bg-secondary' : 'border border-border'}`}
                    onClick={() => setView('canvas')}
                >
                    Canvas
                </button>
                <button
                    type="button"
                    className={`rounded px-2 py-1 ${view === 'source' ? 'bg-secondary' : 'border border-border'}`}
                    onClick={() => setView('source')}
                >
                    Source
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1"
                    onClick={() => {
                        // task 202605241200-space-ux-polish: graphviz uses
                        // the same PreviewPanel viewport as d2, so the
                        // fit / reset buttons apply to it too.
                        if (fileKind === 'd2' || fileKind === 'graphviz') {
                            setFitReq((prev) => prev + 1)
                        }
                    }}
                >
                    居中 Fit
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1"
                    onClick={() => {
                        if (fileKind === 'd2' || fileKind === 'graphviz') {
                            setResetReq((prev) => prev + 1)
                        }
                    }}
                >
                    100%
                </button>
            </div>

            <div className="min-h-0 flex-1">
                {view === 'source' ? (
                    renderSource
                ) : fileKind === 'drawio' ? (
                    drawioValid ? (
                        <DrawIoCanvas
                            key={itemId}
                            initialData={drawioInitialDraft}
                            onChange={(data) => {
                                const xml = typeof data === 'string' ? data : (data as { xml?: string })?.xml ?? ''
                                if (xml && xml !== draft) setDraft(xml)
                            }}
                        />
                    ) : (
                        <SpaceErrorState
                            title="画布解析失败"
                            message="文件内容损坏，可切到源码模式修复"
                            onRetry={() => setView('source')}
                        />
                    )
                ) : fileKind === 'excalidraw' ? (
                    excalidrawState ? (
                        <ExcalidrawCanvas
                            key={itemId}
                            initialData={excalidrawState.initialData}
                            onChange={(data) => {
                                const json = JSON.stringify(data, null, 2)
                                if (json !== draft) setDraft(json)
                            }}
                        />
                    ) : (
                        <SpaceErrorState
                            title="画布解析失败"
                            message="文件内容损坏，可切到源码模式修复"
                            onRetry={() => setView('source')}
                        />
                    )
                ) : (
                    // task 202605241200-space-ux-polish: d2 + graphviz both
                    // ride PreviewPanel; normalizeDiagramSource handles the
                    // empty-draft fallback per engine (avoids "no source"
                    // errors when the user opens a brand-new file).
                    <PreviewPanel
                        adapter={adapter}
                        source={normalizeDiagramSource(fileKind === 'graphviz' ? 'graphviz' : 'd2', draft)}
                        viewport={viewport}
                        onViewportChange={setViewport}
                        fitRequest={fitReq}
                        resetRequest={resetReq}
                    />
                )}
            </div>
        </div>
    )
}
