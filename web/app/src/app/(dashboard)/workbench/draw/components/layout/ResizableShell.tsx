'use client'

import { PanelRightOpen } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'

type Props = {
    main: React.ReactNode
    chat: React.ReactNode
    chatCollapsed?: boolean
    onChatExpand?: () => void
}

// Panel ids fed to react-resizable-panels v4.
const ID_MAIN = 'draw-canvas'
const ID_CHAT = 'draw-chat'

const DEFAULT_LAYOUT = {
    [ID_MAIN]: 72,
    [ID_CHAT]: 28,
}

/**
 * Draw 两栏壳：左 Canvas (≈72%) + 右 AIChat (≈28%)。
 * 对齐 doc 的「画布主区 + 右侧 AI rail」。源码不再走浮窗常驻，code 引擎改用
 * CanvasArea 内的三态切换条（Preview / Source / Split）。
 *
 * AIChat 折叠时塌成右边缘 w-12 窄轨（PanelRightOpen + 竖排标题）。
 * 折叠 / 全屏 / 持久化等动作交回 DrawShell；Shell 只负责 panel 拖拽 + 分割线。
 */
export function ResizableShell({ main, chat, chatCollapsed = false, onChatExpand }: Props) {
    if (chatCollapsed) {
        return (
            <div className="flex min-h-0 flex-1 bg-background text-foreground">
                <div className="min-w-0 flex-1 overflow-hidden">{main}</div>
                <div className="flex w-12 shrink-0 flex-col items-center border-l border-border/60 bg-background py-3">
                    <button
                        type="button"
                        aria-label="展开 AI 助手"
                        title="展开 AI 助手"
                        onClick={onChatExpand}
                        className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <PanelRightOpen size={16} />
                    </button>
                    <span className="mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground [writing-mode:vertical-rl]">
                        AI Assistant
                    </span>
                </div>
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
                <Panel id={ID_MAIN} className="min-w-0 overflow-hidden">
                    {main}
                </Panel>
                <Separator className="w-px bg-border/60 data-[separator-active]:bg-primary" />
                <Panel id={ID_CHAT} className="min-w-0 overflow-hidden">
                    {chat}
                </Panel>
            </Group>
        </div>
    )
}
