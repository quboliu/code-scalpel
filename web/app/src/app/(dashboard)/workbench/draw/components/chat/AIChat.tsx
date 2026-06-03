'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    Bot,
    ChevronRight,
    Copy,
    FileText,
    History,
    Image as ImageIcon,
    Link as LinkIcon,
    MessageSquarePlus,
    PanelRightClose,
    RotateCcw,
    SendHorizontal,
    User2,
} from 'lucide-react'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import { getEngine } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import { Composer, type ComposerCommand, type ComposerReference } from '@/components/composer'
import { useI18n } from '@/lib/i18n'
import { useDrawAgentChat } from '../../hooks/useDrawAgentChat'
import type { AgentEvent, ChatMessage } from '../../lib/types'
import { buildDrawRegistry } from './drawRegistry'
// MentionInput 暂保留至 Composer 接入 live-verify 通过后再删（ADR 0015 §五）。

type Props = {
    engineId: RegisteredEngineId
    source: string
    onSourceChange: (next: string) => void
    activeProjectId?: string | null
    onCollapse?: () => void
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
export function AIChat({ engineId, source, onSourceChange, activeProjectId, onCollapse }: Props) {
    const { t } = useI18n()
    const [text, setText] = useState('')
    const [historyOpen, setHistoryOpen] = useState(false)
    const scrollerRef = useRef<HTMLDivElement | null>(null)

    // ── ADR 0015 共享 Composer 状态：结构化 @ 引用 + arm 的 / 命令 ──────────
    const [references, setReferences] = useState<ComposerReference[]>([])
    const [command, setCommand] = useState<ComposerCommand | null>(null)

    const {
        messages,
        conversations,
        activeConversationId,
        sending,
        send,
        startNewConversation,
        loadConversation,
    } = useDrawAgentChat({
        engineId,
        activeProjectId,
        onSourceDelta: (chunk, final) => {
            if (final) onSourceChange(chunk)
        },
    })

    // 引擎切换时清空已选 @ 引用 / 命令（diagram_set / diagram_paradigm 与引擎绑定，避免漂移）
    useEffect(() => {
        setReferences([])
        setCommand(null)
    }, [engineId])

    const doSubmit = useCallback(() => {
        const trimmed = text.trim()
        if (!trimmed || sending) return
        setText('')
        send({
            text: trimmed,
            engine: engineId,
            source: sourceForAgent(engineId, source),
            // ADR 0015：结构化 @ 引用 + arm 的 / 命令（停止往 text 内嵌 @kind:value token）
            references: references.length ? references : undefined,
            command: command ?? undefined,
        })
        // 引用 / 命令是「本轮一次性」语义：发完即清，下一轮重新 arm。
        setReferences([])
        setCommand(null)
    }, [text, sending, send, engineId, source, references, command])

    // ADR 0015：draw 表面注册表（codeset / diagram_set / diagram_paradigm + 内置命令 + draw skill）
    const drawRegistry = useMemo(
        () =>
            buildDrawRegistry({
                engine: engineId,
                labels: {
                    codeset: t('composer.kind.codeset'),
                    diagramSet: t('composer.kind.diagram_set'),
                    diagramParadigm: t('composer.kind.diagram_paradigm'),
                    cmdClear: t('workbench.draw.cmd.clear'),
                    cmdWeb: t('workbench.draw.cmd.web'),
                    cmdFullscreen: t('workbench.draw.cmd.fullscreen'),
                },
                // /clear 内置转控：选中即执行（清空对话），返回 true 表示已消费、不落 chip。
                onClear: () => {
                    startNewConversation()
                    return true
                },
                // /web、/fullscreen 暂为占位：尚无对应状态，落 chip 留待后端/后续接线。
            }),
        [engineId, t, startNewConversation],
    )

    // Task 202605240059：重新生成按钮的处理器
    // —— 找到该 assistant 消息之前的最后一条 user 消息，把 lastError.hint 拼到末尾重发，
    // 让 LLM 知道上一次输出哪里不合法（例如「请用 erDiagram 而非 CREATE TABLE」）。
    const regenerateFromMessage = useCallback(
        (failedAssistantId: string) => {
            if (sending) return
            const idx = messages.findIndex((m) => m.id === failedAssistantId)
            if (idx < 0) return
            const failedMsg = messages[idx]
            const prevUser = messages
                .slice(0, idx)
                .reverse()
                .find((m) => m.role === 'user')
            if (!prevUser) return
            const reason = failedMsg.meta?.lastError?.reason ?? ''
            const hint = failedMsg.meta?.lastError?.hint ?? ''
            const fixupSuffix = hint
                ? `\n\n【修复请求】上次生成失败：${reason}。${hint}`
                : ''
            send({
                text: prevUser.content + fixupSuffix,
                engine: engineId,
                source: sourceForAgent(engineId, source),
            })
        },
        [messages, sending, send, engineId, source],
    )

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
                        onClick={onCollapse}
                        className="rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <PanelRightClose size={14} />
                    </button>
                    <button
                        type="button"
                        aria-label="历史对话"
                        onClick={() => setHistoryOpen((v) => !v)}
                        className="rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <History size={14} />
                    </button>
                    <button
                        type="button"
                        aria-label="新对话"
                        onClick={() => {
                            startNewConversation()
                            setHistoryOpen(false)
                        }}
                        className="rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <MessageSquarePlus size={14} />
                    </button>
                </div>
            </div>

            {historyOpen ? (
                <div className="border-b border-border/60 bg-muted/10 px-3 py-2">
                    <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">历史对话</span>
                        <span className="text-[10px] text-muted-foreground/70">最近 {conversations.length}</span>
                    </div>
                    {conversations.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-border/70 px-3 py-2 text-xs text-muted-foreground">
                            暂无历史对话
                        </p>
                    ) : (
                        <ul className="max-h-48 space-y-1 overflow-y-auto">
                            {conversations.map((c) => (
                                <li key={c.id}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            loadConversation(c.id)
                                            setHistoryOpen(false)
                                        }}
                                        className={`w-full rounded-lg px-2.5 py-2 text-left hover:bg-muted ${
                                            c.id === activeConversationId ? 'bg-muted' : ''
                                        }`}
                                    >
                                        <span className="block truncate text-xs font-medium text-foreground">
                                            {c.title}
                                        </span>
                                        <span className="mt-0.5 block text-[10px] text-muted-foreground">
                                            {new Date(c.updatedAt).toLocaleString()} · {c.messages.length} 条
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : null}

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
                                    <AssistantStepCard
                                        message={m}
                                        sending={sending}
                                        onRegenerate={() => regenerateFromMessage(m.id)}
                                    />
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Composer —— ADR 0015 共享 Composer（@ 引用 / 命令） */}
            <div className="border-t border-border/60 bg-background p-3">
                <div className="rounded-2xl border border-border/60 bg-muted/20 px-3 pb-2 pt-3 transition-colors focus-within:border-foreground/30">
                    <Composer
                        registry={drawRegistry}
                        value={text}
                        references={references}
                        command={command}
                        onChange={setText}
                        onReferencesChange={setReferences}
                        onCommandChange={setCommand}
                        onSubmit={doSubmit}
                        placeholder="Type your message... (@ 引资源 / 调命令)"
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

function sourceForAgent(engineId: RegisteredEngineId, source: string) {
    const defaultSource = getEngine(engineId).defaultSource
    if (source.trim() === defaultSource.trim()) return ''
    return source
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

function AssistantStepCard({
    message,
    sending,
    onRegenerate,
}: {
    message: ChatMessage
    sending: boolean
    onRegenerate?: () => void
}) {
    const events = message.events ?? []
    const done = !!message.content || events.some((e) => e.type === 'tool_result')
    // Task 202605240059：服务端校验失败时 meta.generationFailed=true；优先信任 meta，
    // 但 events 里有 error 也算（旧前端兼容）。
    const isError = !!message.meta?.generationFailed || events.some((e) => e.type === 'error')
    const inProgress = sending && !done && !isError
    // 失败时默认展开 events，让用户看到 hint；其他状态默认折叠。
    const [open, setOpen] = useState(isError)
    const lastError = message.meta?.lastError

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

                {/* Task 202605240059：失败时显式渲染 reason + hint，并提供 inline 重试入口 */}
                {isError && lastError ? (
                    <div className="rounded-xl border border-rose-200/70 bg-rose-50/60 p-3 text-[12px] text-rose-900 dark:border-rose-700/40 dark:bg-rose-950/30 dark:text-rose-200">
                        <p className="font-medium">{lastError.reason ?? '生成失败'}</p>
                        {lastError.hint ? (
                            <p className="mt-1 text-rose-700/90 dark:text-rose-200/80">{lastError.hint}</p>
                        ) : null}
                        {onRegenerate ? (
                            <button
                                type="button"
                                onClick={onRegenerate}
                                disabled={sending}
                                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-rose-700 px-3 py-1 text-[11px] font-medium text-white shadow-soft transition-colors hover:bg-rose-800 disabled:opacity-50"
                            >
                                <RotateCcw size={11} /> 携带提示重新生成
                            </button>
                        ) : null}
                    </div>
                ) : null}

                {open ? <EventTimeline events={events} /> : null}
            </div>

            <button
                type="button"
                aria-label="重新生成"
                onClick={onRegenerate}
                disabled={!onRegenerate || sending}
                className="mt-0.5 rounded-full border border-border/60 p-1.5 text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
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
