'use client'

import { useCallback, useState } from 'react'
import {
    Code2,
    Download,
    FileJson,
    FileText,
    Image,
    LayoutTemplate,
    MessageSquare,
    RotateCcw,
    Settings2,
} from 'lucide-react'
import { useDrawingStore } from '../store/drawing-store'

export type PanelVisibility = {
    code: boolean
    properties: boolean
    chat: boolean
}

interface DrawingToolbarProps {
    panels: PanelVisibility
    onTogglePanel: (panel: keyof PanelVisibility) => void
    onOpenTemplates?: () => void
}

function downloadFile(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
}

export function DrawingToolbar({ panels, onTogglePanel, onOpenTemplates }: DrawingToolbarProps) {
    const { resetDiagram, excalidrawAPI, elements, code, format } = useDrawingStore()
    const [showExportMenu, setShowExportMenu] = useState(false)

    const exportPNG = useCallback(async () => {
        if (!excalidrawAPI) return
        try {
            const { exportToBlob } = await import('@excalidraw/excalidraw')
            const blob = await exportToBlob({
                elements: excalidrawAPI.getSceneElements(),
                appState: excalidrawAPI.getAppState(),
                files: excalidrawAPI.getFiles(),
                mimeType: 'image/png',
                quality: 1,
            })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = 'diagram.png'
            a.click()
            URL.revokeObjectURL(url)
        } catch (err) {
            console.error('Export PNG failed:', err)
        }
        setShowExportMenu(false)
    }, [excalidrawAPI])

    const exportSVG = useCallback(async () => {
        if (!excalidrawAPI) return
        try {
            const { exportToSvg } = await import('@excalidraw/excalidraw')
            const svg = await exportToSvg({
                elements: excalidrawAPI.getSceneElements(),
                appState: excalidrawAPI.getAppState(),
                files: excalidrawAPI.getFiles(),
            })
            const svgString = new XMLSerializer().serializeToString(svg)
            downloadFile(svgString, 'diagram.svg', 'image/svg+xml')
        } catch (err) {
            console.error('Export SVG failed:', err)
        }
        setShowExportMenu(false)
    }, [excalidrawAPI])

    const exportMermaid = useCallback(() => {
        if (format === 'mermaid' && code) {
            downloadFile(code, 'diagram.mmd', 'text/plain')
        }
        setShowExportMenu(false)
    }, [code, format])

    const exportJSON = useCallback(() => {
        if (!excalidrawAPI) return
        const data = {
            type: 'excalidraw',
            version: 2,
            elements: excalidrawAPI.getSceneElements(),
            appState: { viewBackgroundColor: '#ffffff' },
            files: excalidrawAPI.getFiles(),
        }
        downloadFile(JSON.stringify(data, null, 2), 'diagram.excalidraw', 'application/json')
        setShowExportMenu(false)
    }, [excalidrawAPI])

    return (
        <div className="flex h-10 items-center justify-between border-b border-border bg-white px-3">
            <div className="flex items-center gap-1">
                <span className="mr-2 text-sm font-semibold text-foreground">Drawing Agent</span>
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                    Beta
                </span>
            </div>

            <div className="flex items-center gap-0.5">
                {/* Panel toggles */}
                <ToolbarButton icon={Code2} label="Code" active={panels.code} onClick={() => onTogglePanel('code')} />
                <ToolbarButton icon={Settings2} label="Properties" active={panels.properties} onClick={() => onTogglePanel('properties')} />
                <ToolbarButton icon={MessageSquare} label="Chat" active={panels.chat} onClick={() => onTogglePanel('chat')} />

                <div className="mx-1.5 h-4 w-px bg-border" />

                {/* Templates */}
                {onOpenTemplates && (
                    <ToolbarButton icon={LayoutTemplate} label="Templates" onClick={onOpenTemplates} />
                )}

                {/* Export dropdown */}
                <div className="relative">
                    <ToolbarButton
                        icon={Download}
                        label="Export"
                        onClick={() => setShowExportMenu(!showExportMenu)}
                        disabled={elements.length === 0}
                    />
                    {showExportMenu && (
                        <>
                            <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
                            <div className="absolute right-0 top-full z-50 mt-1 w-44 rounded-lg border border-border bg-background py-1 shadow-lg">
                                <ExportMenuItem icon={Image} label="Export as PNG" onClick={exportPNG} />
                                <ExportMenuItem icon={FileText} label="Export as SVG" onClick={exportSVG} />
                                <ExportMenuItem icon={Code2} label="Export as Mermaid" onClick={exportMermaid} disabled={format !== 'mermaid'} />
                                <ExportMenuItem icon={FileJson} label="Export as Excalidraw" onClick={exportJSON} />
                            </div>
                        </>
                    )}
                </div>

                <ToolbarButton icon={RotateCcw} label="Reset" onClick={resetDiagram} />
            </div>
        </div>
    )
}

function ExportMenuItem({
    icon: Icon,
    label,
    onClick,
    disabled,
}: {
    icon: React.ComponentType<{ className?: string }>
    label: string
    onClick: () => void
    disabled?: boolean
}) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-30"
        >
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            {label}
        </button>
    )
}

function ToolbarButton({
    icon: Icon,
    label,
    active,
    disabled,
    onClick,
}: {
    icon: React.ComponentType<{ className?: string }>
    label: string
    active?: boolean
    disabled?: boolean
    onClick: () => void
}) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            title={label}
            className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
                active
                    ? 'bg-foreground/[0.08] font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            } disabled:opacity-30`}
        >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
        </button>
    )
}
