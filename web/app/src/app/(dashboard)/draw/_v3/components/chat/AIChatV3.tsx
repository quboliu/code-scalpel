'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/registry'
import { useDrawAgentChat } from '../../hooks/useDrawAgentChat'
import type { ChatMessage } from '../../lib/types'
import { AgentInspector } from './AgentInspector'
import { AttachmentTabs, type AttachmentTab } from './AttachmentTabs'
import { MentionInput } from './MentionInput'

type Props = {
    engineId: RegisteredEngineId
    source: string
    onSourceChange: (next: string) => void
    activeProjectId?: string | null
}

/**
 * AIChatV3 — Draw V3 右栏的会话面板。
 *
 * P4-α 形态：
 *   - AttachmentTabs（文本 ✅ / 文件 P4-β / 图片 P4-β）
 *   - MentionInput（@ 引用 popover：diagram 走真 API，symbol/file 暂为 P6 占位）
 *   - 消息线程（user / assistant 气泡），ChatBubble 简洁直接
 *   - AgentInspector（折叠 / 展开；当前空态，P6 接 SSE 后填充工具时间线）
 *
 * 会话状态由 useDrawAgentChat 持有；P4-α 还走 V2 /api/draw/chat，
 * 把流式文本累积进 assistant 消息；若检测到 ```engine ... ``` 围栏，
 * 提取出源码 push 给 onSourceChange（让 Monaco / Canvas 同步刷新）。
 * P6 会替换为 SSE 事件解析 + DrawAgent V3 协议。
 */
export function AIChatV3({ engineId, source, onSourceChange, activeProjectId }: Props) {
    const [text, setText] = useState('')
    const [tab, setTab] = useState<AttachmentTab>('text')
    const scrollerRef = useRef<HTMLDivElement | null>(null)

    const { messages, sending, send } = useDrawAgentChat({
        onSourceDelta: (chunk, final) => {
            if (final) onSourceChange(chunk)
        },
    })

    const doSubmit = useCallback(() => {
        const trimmed = text.trim()
        if (!trimmed || sending) return
        setText('')
        send({ text: trimmed, engine: engineId, source })
    }, [text, sending, send, engineId, source])

    // Stick scroll to bottom on new messages.
    useEffect(() => {
        const el = scrollerRef.current
        if (!el) return
        el.scrollTop = el.scrollHeight
    }, [messages])

    return (
        <div className="flex h-full flex-col bg-background text-foreground">
            {/* Header (under RightPanel's own header bar) */}
            <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
                <span>对话 · {engineId}</span>
                <span>{messages.length} 条消息</span>
            </div>

            {/* Thread */}
            <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
                {messages.length === 0 ? (
                    <EmptyHint engineId={engineId} />
                ) : (
                    <ul className="space-y-3">
                        {messages.map((m) => (
                            <ChatBubble key={m.id} message={m} />
                        ))}
                    </ul>
                )}
            </div>

            {/* Inspector */}
            <AgentInspector messages={messages} />

            {/* Composer */}
            <div className="border-t border-border">
                <AttachmentTabs active={tab} onChange={setTab} />
                {tab === 'text' ? (
                    <div className="space-y-1.5 px-2 py-2">
                        <MentionInput
                            value={text}
                            onChange={setText}
                            onSubmit={doSubmit}
                            placeholder={'描述你想画的，或用 @ 引用项目实体 / 图集 ……'}
                            activeProjectId={activeProjectId}
                            disabled={sending}
                        />
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            <span>Enter 发送 · Shift+Enter 换行</span>
                            <button
                                type="button"
                                onClick={doSubmit}
                                disabled={sending || !text.trim()}
                                className="ml-auto inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                            >
                                <Send size={12} />
                                {sending ? '生成中…' : '发送'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                        {tab === 'file' ? '文件附件' : '图片附件'} 输入在 P4-β 实装。
                    </div>
                )}
            </div>
        </div>
    )
}

function EmptyHint({ engineId }: { engineId: RegisteredEngineId }) {
    return (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
            <div className="text-sm">DrawAgent 待命</div>
            <div>当前引擎：{engineId}</div>
            <div className="max-w-xs">
                提示：先在左栏选一个已分析项目，然后用 <span className="font-mono">@project:</span>
                <span className="font-mono">@symbol:</span>
                <span className="font-mono">@diagram:</span> 把事实锚点带进对话。
            </div>
        </div>
    )
}

function ChatBubble({ message }: { message: ChatMessage }) {
    const isUser = message.role === 'user'
    return (
        <li className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
            <div
                className={`max-w-[88%] whitespace-pre-wrap rounded-lg px-3 py-2 text-[13px] ${
                    isUser
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-foreground'
                }`}
            >
                {message.content || (
                    <span className="italic opacity-60">…</span>
                )}
            </div>
        </li>
    )
}
