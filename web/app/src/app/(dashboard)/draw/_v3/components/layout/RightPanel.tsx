'use client'

import { AIChat } from '@/app/(dashboard)/draw/_v2/components/AIChat'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v2/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    source: string
    onSourceChange: (next: string) => void
}

/**
 * Draw V3 右栏。P3 阶段先用 V2 的 AIChat 占位，P4 会换成真正的
 * AIChatV3 —— 含 @ 引用 popover、AgentInspector 时间线、流式 source delta 渲染等。
 *
 * 顶端预留小条用于 P4 的「Tool 时间线」入口。
 */
export function RightPanel({ engineId, source, onSourceChange }: Props) {
    return (
        <div className="flex h-full flex-col bg-background">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                <span>AI Chat（P3：V2 占位 / P4 → AIChatV3）</span>
                <span className="rounded bg-muted px-1 text-[10px] normal-case tracking-normal">
                    {engineId}
                </span>
            </div>
            <div className="min-h-0 flex-1">
                <AIChat engine={engineId} source={source} onSourceChange={onSourceChange} />
            </div>
        </div>
    )
}
