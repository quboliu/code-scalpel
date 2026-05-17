'use client'

import { useCallback, useEffect, useState } from 'react'
import { ExcalidrawCanvas } from './canvas/ExcalidrawCanvas'
import { DiagramCodeEditor } from './code-editor/DiagramCodeEditor'
import { PropertiesPanel } from './properties/PropertiesPanel'
import { ChatPanel } from './chat/ChatPanel'
import { DrawingToolbar, type PanelVisibility } from './toolbar/DrawingToolbar'
import { TemplateDialog } from './toolbar/TemplateDialog'
import { useDrawingStore } from './store/drawing-store'
import { useSyncEngine } from './store/sync-engine'
import type { DiagramTemplate } from '@/app/(dashboard)/draw/_legacy/lib/drawing/templates'

export function DrawingWorkspace() {
    const [panels, setPanels] = useState<PanelVisibility>({
        code: true,
        properties: false,
        chat: false,
    })
    const [showTemplates, setShowTemplates] = useState(false)

    const { code, format, setCode, setFormat } = useDrawingStore()
    const { syncCodeToCanvas } = useSyncEngine()

    // Initial sync: render default Mermaid code on mount
    useEffect(() => {
        if (format === 'mermaid' && code) {
            const timer = setTimeout(() => {
                void syncCodeToCanvas(code)
            }, 1000)
            return () => clearTimeout(timer)
        }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const handleTogglePanel = useCallback((panel: keyof PanelVisibility) => {
        setPanels((prev) => ({ ...prev, [panel]: !prev[panel] }))
    }, [])

    const handleSelectTemplate = useCallback(
        (template: DiagramTemplate) => {
            setFormat('mermaid')
            setCode(template.mermaidCode)
            void syncCodeToCanvas(template.mermaidCode)
        },
        [setFormat, setCode, syncCodeToCanvas],
    )

    const activeSidePanelCount =
        (panels.code ? 1 : 0) + (panels.properties ? 1 : 0) + (panels.chat ? 1 : 0)

    return (
        <div className="flex h-full flex-col">
            <DrawingToolbar
                panels={panels}
                onTogglePanel={handleTogglePanel}
                onOpenTemplates={() => setShowTemplates(true)}
            />

            <div className="flex flex-1 overflow-hidden">
                {/* Main canvas area */}
                <div
                    className="flex-1"
                    style={{
                        minWidth: activeSidePanelCount > 0 ? '40%' : '100%',
                    }}
                >
                    <ExcalidrawCanvas />
                </div>

                {/* Side panels */}
                {panels.code && (
                    <div style={{ width: '320px', minWidth: '280px' }} className="shrink-0">
                        <DiagramCodeEditor />
                    </div>
                )}

                {panels.properties && (
                    <div style={{ width: '240px', minWidth: '200px' }} className="shrink-0">
                        <PropertiesPanel />
                    </div>
                )}

                {panels.chat && (
                    <div style={{ width: '320px', minWidth: '280px' }} className="shrink-0">
                        <ChatPanel />
                    </div>
                )}
            </div>

            {/* Template dialog */}
            <TemplateDialog
                open={showTemplates}
                onClose={() => setShowTemplates(false)}
                onSelect={handleSelectTemplate}
            />
        </div>
    )
}
