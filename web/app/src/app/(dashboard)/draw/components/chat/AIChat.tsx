'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
    Bot,
    ChevronRight,
    Copy,
    FileText,
    Image as ImageIcon,
    Link as LinkIcon,
    MessageSquarePlus,
    PanelLeftClose,
    RotateCcw,
    SendHorizontal,
    User2,
} from 'lucide-react'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/lib/engines/registry'
import { useDrawAgentChat } from '../../hooks/useDrawAgentChat'
import type { AgentEvent, ChatMessage } from '../../lib/types'
import { MentionInput } from './MentionInput'

type Props = {
    engineId: RegisteredEngineId
    source: string
    onSourceChange: (next: string) => void
    activeProjectId?: string | null
}

/**
 * AIChat —— 视觉对齐 ai-draw-nexus 的左栏 AI Assistant。
 *
 *  • header：`AI Assistant` + 副 `New / Modify current diagram` + 折叠 / new chat 双 icon
 *  • 空状态：圆形 robot icon + `Describe your requirements`
 *  • 消息：user = 深 slate 圆 pill + 头像；assistant = 浅灰圆角 step card + ✅ +
 *    可展开 reasoning / tool_use / source delta（接 useDrawAgentChat 的 events）
 *  • 底部 composer：textarea 浅底 + 3 attach icon + 圆形深 slate send btn
 */
export function AIChat({ engineId, source, onSourceChange, activeProjectId }: Props) {
    const [text, setText] = useState('')
    const scrollerRef = useRef<HTMLDivElement | null>(null)

    const { messages, sending, send, reset } = useDrawAgentChat({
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

    useEffect(() => {
        const el = scrollerRef.current
        if (!el) return
        el.scrollTop = el.scrollHeight
    }, [messages])

    const hasMessages = messages.length > 0

    return (
        <div className="flex h-full flex-col bg-background text-foreground">
            {/* Header */}
            <div className="flex h-14 items-center gap-2 border-b border-border/60 px-4">
                <div className="flex flex-col leading-tight">
                    <span className="text-sm font-semibold">AI Assistant</span>
                    <span className="text-[11px] text-muted-foreground">
                        {hasMessages ? 'Modify current diagram' : 'New diagram'}
                    </span>
                </div>
                <div className="ml-auto flex items-center gap-1">
                    <button
                        type="button"
                        aria-label="折叠"
                        className="rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <PanelLeftClose size={14} />
                    </button>
                    <button
                        type="button"
                        aria-label="新对话"
                        onClick={reset}
                        className="rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <MessageSquarePlus size={14} />
                    </button>
                </div>
            </div>

            {/* Thread */}
            <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                {!hasMessages ? (
                    <EmptyState />
                ) : (
                    <ul className="space-y-4">
                        {messages.map((m) => (
                            <li key={m.id}>
                                {m.role === 'user' ? (
                                    <UserBubble content={m.content} />
                                ) : (
                                    <AssistantStepCard message={m} sending={sending} />
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Composer */}
            <div className="border-t border-border/60 bg-background p-3">
                <div className="rounded-2xl border border-border/60 bg-muted/20 px-3 pb-2 pt-3 transition-colors focus-within:border-foreground/30">
                    <MentionInput
                        value={text}
                        onChange={setText}
                        onSubmit={doSubmit}
                        placeholder="Type your message... (image paste supported)"
                        activeProjectId={activeProjectId}
                        disabled={sending}
                    />
                    <div className="mt-2 flex items-center gap-1">
                        <AttachIcon icon={<ImageIcon size={15} />} label="附加图片" />
                        <AttachIcon icon={<FileText size={15} />} label="附加文件" />
                        <AttachIcon icon={<LinkIcon size={15} />} label="附加链接" />
                        <button
                            type="button"
                            onClick={doSubmit}
                            disabled={sending || !text.trim()}
                            aria-label="发送"
                            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white shadow-soft transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-30 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                        >
                            <SendHorizontal size={15} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

function EmptyState() {
    return (
        <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-muted text-muted-foreground shadow-soft">
                <Bot size={26} />
            </div>
            <p className="text-sm text-muted-foreground">Describe your requirements</p>
        </div>
    )
}

function UserBubble({ content }: { content: string }) {
    return (
        <div className="flex items-start justify-end gap-2">
            <div className="group flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(content)}
                    aria-label="复制"
                    className="opacity-0 transition-opacity hover:opacity-100 group-hover:opacity-60"
                >
                    <Copy size={12} />
                </button>
                <div className="max-w-[260px] rounded-2xl bg-slate-900 px-4 py-2 text-[13px] leading-relaxed text-white dark:bg-slate-100 dark:text-slate-900">
                    {content}
                </div>
            </div>
            <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                <User2 size={13} />
            </div>
        </div>
    )
}

function AssistantStepCard({ message, sending }: { message: ChatMessage; sending: boolean }) {
    const [open, setOpen] = useState(false)
    const events = message.events ?? []
    const done = !!message.content || events.some((e) => e.type === 'tool_result')
    const isError = events.some((e) => e.type === 'error')
    const inProgress = sending && !done && !isError

    return (
        <div className="flex items-start gap-2">
            <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border/60 bg-background text-muted-foreground">
                <Bot size={13} />
            </div>
            <div className="flex-1 space-y-2">
                {message.content ? (
                    <div className="rounded-2xl border border-border/60 bg-muted/30 px-3 py-2 text-[13px] leading-relaxed">
                        {message.content}
                    </div>
                ) : null}

                <button
                    type="button"
                    onClick={() => events.length && setOpen((v) => !v)}
                    disabled={!events.length}
                    className="flex w-full items-center gap-2 rounded-full border border-border/60 bg-background px-3 py-1.5 text-[12px] disabled:opacity-60"
                >
                    {inProgress ? (
                        <>
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                            <span className="text-muted-foreground">Generating...</span>
                        </>
                    ) : isError ? (
                        <>
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            <span className="text-rose-700 dark:text-rose-300">Failed</span>
                        </>
                    ) : (
                        <>
                            <CheckDot />
                            <span>Completed</span>
                        </>
                    )}
                    <ChevronRight
                        size={12}
                        className={`ml-auto text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`}
                    />
                </button>

                {open ? <EventTimeline events={events} /> : null}
            </div>

            <button
                type="button"
                aria-label="重发"
                className="mt-0.5 rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted"
            >
                <RotateCcw size={13} />
            </button>
        </div>
    )
}

function CheckDot() {
    return (
        <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-white">
            <svg viewBox="0 0 14 14" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7l3 3 5-6" />
            </svg>
        </span>
    )
}

function EventTimeline({ events }: { events: AgentEvent[] }) {
    if (!events.length) {
        return <p className="text-[11px] text-muted-foreground">（无事件）</p>
    }
    return (
        <ul className="space-y-1.5 rounded-lg border border-border/60 bg-muted/10 p-2 text-[11px]">
            {events.map((e, i) => (
                <li key={i} className="flex gap-2">
                    <span className="text-muted-foreground">{labelOf(e.type)}</span>
                    <span className="flex-1 truncate text-foreground/80">{summaryOf(e)}</span>
                </li>
            ))}
        </ul>
    )
}

function labelOf(t: string): string {
    return (
        ({ thought: '💭', tool_use: '🔧', tool_result: '✅', source_delta: '✎', error: '⚠️' } as const)[
            t as 'thought' | 'tool_use' | 'tool_result' | 'source_delta' | 'error'
        ] ?? '·'
    )
}

function summaryOf(e: AgentEvent): string {
    switch (e.type) {
        case 'thought':
            return e.text
        case 'tool_use':
            return `${e.name}(${e.args ? JSON.stringify(e.args).slice(0, 60) : ''})`
        case 'tool_result':
            return e.summary
        case 'source_delta':
            return `+${e.chunk.length} 字符`
        case 'error':
            return e.message
        default:
            return ''
    }
}

function AttachIcon({ icon, label }: { icon: React.ReactNode; label: string }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            className="rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
            {icon}
        </button>
    )
}
