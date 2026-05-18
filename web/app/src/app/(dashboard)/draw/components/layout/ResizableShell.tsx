'use client'

import { Group, Panel, Separator } from 'react-resizable-panels'

type Props = {
    left: React.ReactNode
    right: React.ReactNode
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
export function ResizableShell({ left, right }: Props) {
    return (
        <div className="h-[calc(100vh-3.5rem-3.5rem)] bg-background text-foreground">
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
