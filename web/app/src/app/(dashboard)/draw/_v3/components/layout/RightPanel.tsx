'use client'

import { AIChatV3 } from '../chat/AIChatV3'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    source: string
    onSourceChange: (next: string) => void
    activeProjectId?: string | null
}

/**
 * Draw V3 右栏。P4 起切到 AIChatV3 —— 支持 @ 引用、AgentInspector 时间线、
 * 流式 source delta 注入。P4-α 仍走 V2 chat endpoint；P6 切到 DrawAgent SSE。
 */
export function RightPanel({ engineId, source, onSourceChange, activeProjectId }: Props) {
    return (
        <div className="flex h-full flex-col bg-background">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                <span>AI Chat（V3）</span>
                <span className="rounded bg-muted px-1 text-[10px] normal-case tracking-normal">
                    {engineId}
                </span>
            </div>
            <div className="min-h-0 flex-1">
                <AIChatV3
                    engineId={engineId}
                    source={source}
                    onSourceChange={onSourceChange}
                    activeProjectId={activeProjectId}
                />
            </div>
        </div>
    )
}
