'use client'

import { AIChat } from '../chat/AIChat'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    source: string
    onSourceChange: (next: string) => void
    activeProjectId?: string | null
    onCollapse?: () => void
}

/**
 * Draw 左栏（命名沿用 RightPanel 历史，实际位置已是左）—— 直接渲染 AIChat。
 * AIChat 自带 header + 空状态 + 消息列 + composer，外层不再加任何 wrapper。
 */
export function RightPanel({ engineId, source, onSourceChange, activeProjectId, onCollapse }: Props) {
    return (
        <AIChat
            engineId={engineId}
            source={source}
            onSourceChange={onSourceChange}
            activeProjectId={activeProjectId}
            onCollapse={onCollapse}
        />
    )
}
