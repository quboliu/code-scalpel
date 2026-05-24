'use client'

import { PanelLeftOpen } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'

type Props = {
    left: React.ReactNode
    right: React.ReactNode
    leftCollapsed?: boolean
    onLeftExpand?: () => void
}

// Panel ids fed to react-resizable-panels v4.
const ID_LEFT = 'draw-chat'
const ID_RIGHT = 'draw-canvas'

const DEFAULT_LAYOUT = {
    [ID_LEFT]: 28,
    [ID_RIGHT]: 72,
}

/**
 * Draw 两栏壳：左 AIChat (≈28%) + 右 Canvas (≈72%)。
 * 视觉对齐 ai-draw-nexus 的两栏布局；Monaco 源码改走 FloatingSourcePanel
 * 浮窗（点 TopToolbar 的 Source 按钮触发），不常驻屏幕。
 *
 * 折叠 / 全屏 / Tab 持久化等动作交回 DrawShell 用 CSS 类切换，
 * Shell 本体保持极简，只负责 panel 拖拽 + 分割线渲染。
 */
export function ResizableShell({ left, right, leftCollapsed = false, onLeftExpand }: Props) {
    if (leftCollapsed) {
        return (
            <div className="flex min-h-0 flex-1 bg-background text-foreground">
                <div className="flex w-12 shrink-0 flex-col items-center border-r border-border/60 bg-background py-3">
                    <button
                        type="button"
                        aria-label="展开 AI 助手"
                        title="展开 AI 助手"
                        onClick={onLeftExpand}
                        className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <PanelLeftOpen size={16} />
                    </button>
                    <span className="mt-3 rotate-180 text-[11px] font-medium uppercase tracking-wider text-muted-foreground [writing-mode:vertical-rl]">
                        AI Assistant
                    </span>
                </div>
                <div className="min-w-0 flex-1 overflow-hidden">{right}</div>
            </div>
        )
    }

    return (
        <div className="min-h-0 flex-1 bg-background text-foreground">
            <Group
                orientation="horizontal"
                defaultLayout={DEFAULT_LAYOUT}
                className="h-full w-full"
            >
                <Panel id={ID_LEFT} className="min-w-0 overflow-hidden">
                    {left}
                </Panel>
                <Separator className="w-px bg-border/60 data-[separator-active]:bg-primary" />
                <Panel id={ID_RIGHT} className="min-w-0 overflow-hidden">
                    {right}
                </Panel>
            </Group>
        </div>
    )
}
