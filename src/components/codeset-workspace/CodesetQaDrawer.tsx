'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileCode, Loader2, MessageSquare, Send, Square, Wrench, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import type { QASource } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useTaskStore, type QAMessage, type QAToolStep } from '@/stores/useTaskStore'

interface CodesetQaDrawerProps {
    projectId: string
    activePath: string
    onClose: () => void
    embedded?: boolean
}

const EXAMPLES = [
    '解释当前文件的主要职责',
    '这个模块的上游调用者是谁？',
    '指出这段代码最值得重构的地方',
]

function messageText(message: QAMessage) {
    return message.content || message.error || message.thinking || ''
}

function buildHistory(messages: QAMessage[]) {
    return messages
        .filter((message) => !message.loading)
        .map((message) => ({
            role: message.role,
            content: messageText(message),
        }))
        .filter((item) => item.content.trim().length > 0)
}

function ToolSteps({ steps }: { steps?: QAToolStep[] }) {
    if (!steps || steps.length === 0) return null

    return (
        <div className="mt-2 space-y-1.5">
            {steps.map((step, index) => (
                <div key={`${step.toolName}-${index}`} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] text-gray-500">
                    <div className="flex items-center gap-1.5">
                        <Wrench className="h-3 w-3 text-gray-400" />
                        <span className="truncate font-medium text-gray-700">{step.toolName}</span>
                        <span className={cn(
                            'ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium',
                            step.status === 'running' ? 'bg-blue-50 text-blue-600' : step.status === 'failed' ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600',
                        )}>
                            {step.status}
                        </span>
                    </div>
                    {step.reasoning ? <p className="mt-1 line-clamp-2 text-gray-400">{step.reasoning}</p> : null}
                    {step.error ? <p className="mt-1 line-clamp-2 text-red-500">{step.error}</p> : null}
                </div>
            ))}
        </div>
    )
}

function SourceList({ sources, projectId }: { sources?: QASource[]; projectId: string }) {
    if (!sources || sources.length === 0) return null

    return (
        <div className="mt-2 space-y-1.5">
            {sources.slice(0, 5).map((source, index) => (
                <Link
                    key={`${source.file}-${source.start_line}-${index}`}
                    href={`/codesets/${projectId}/files?path=${encodeURIComponent(source.file)}&line=${source.start_line}`}
                    className="block rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 transition-colors hover:border-gray-300 hover:bg-gray-50"
                >
                    <div className="flex items-center gap-1.5 text-[11px]">
                        <FileCode className="h-3 w-3 shrink-0 text-gray-400" />
                        <span className="truncate font-medium text-gray-700">{source.name || source.file}</span>
                        {typeof source.score === 'number' ? (
                            <span className="ml-auto text-[10px] text-gray-400">{Math.round(source.score * 100)}%</span>
                        ) : null}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-gray-400">
                        {source.file}
                        {source.start_line > 0 ? `:${source.start_line}` : ''}
                    </div>
                </Link>
            ))}
        </div>
    )
}

function AssistantMessage({ message, projectId }: { message: QAMessage; projectId: string }) {
    return (
        <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-gray-100 px-3 py-2 text-gray-800">
            {message.thinking ? (
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-gray-500">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span className="truncate">{message.thinking}</span>
                </div>
            ) : null}
            {message.error ? (
                <p className="whitespace-pre-wrap text-sm text-red-600">{message.error}</p>
            ) : message.content ? (
                <MarkdownView
                    markdown={message.content}
                    compact
                    preview
                    fileLinkBase={`/codesets/${projectId}/files`}
                    className="codeset-qa-markdown"
                />
            ) : message.loading ? (
                <div className="flex items-center gap-1.5 py-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" />
                </div>
            ) : null}
            <ToolSteps steps={message.toolSteps} />
            <SourceList sources={message.sources as QASource[] | undefined} projectId={projectId} />
        </div>
    )
}

export function CodesetQaDrawer({ projectId, activePath, onClose, embedded = false }: CodesetQaDrawerProps) {
    const [question, setQuestion] = useState('')
    const tasks = useTaskStore((state) => state.tasks)
    const startQATask = useTaskStore((state) => state.startQATask)
    const cancelTask = useTaskStore((state) => state.cancelTask)
    const scrollerRef = useRef<HTMLDivElement>(null)

    const activeTask = useMemo(() => {
        return Object.values(tasks)
            .filter((task) => task.type === 'qa' && task.projectId === projectId)
            .sort((a, b) => b.createdAt - a.createdAt)[0]
    }, [projectId, tasks])

    const messages = useMemo(() => activeTask?.messages || [], [activeTask])
    const running = activeTask?.status === 'running'

    useEffect(() => {
        scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages.length, running])

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [onClose])

    const ask = useCallback((raw: string) => {
        const text = raw.trim()
        if (!text || running) return
        const scopedQuestion = activePath
            ? `${text}\n\n当前文件：${activePath}`
            : text
        const existingMessages = messages.filter((message) => !message.loading)
        startQATask(projectId, scopedQuestion, buildHistory(existingMessages), existingMessages)
        setQuestion('')
    }, [activePath, messages, projectId, running, startQATask])

    const content = (
        <>
            {embedded ? (
                <div className="flex h-10 shrink-0 items-center border-b border-gray-100 px-3">
                    <div className="truncate font-mono text-[11px] text-gray-400">{activePath || projectId}</div>
                </div>
            ) : (
                <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-950">
                        <MessageSquare className="h-4 w-4 text-gray-500" />
                        QA
                    </div>
                    <div className="truncate font-mono text-[11px] text-gray-400">{activePath || projectId}</div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                    aria-label="关闭 QA"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
            )}

            <div ref={scrollerRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm">
                {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-5 text-center text-xs text-gray-400">
                        <MessageSquare className="mb-3 h-8 w-8 text-gray-300" />
                        <p>基于当前 codeset 提问，答案会复用图谱检索、工具调用和引用链路。</p>
                        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                            {EXAMPLES.map((item) => (
                                <button
                                    key={item}
                                    type="button"
                                    onClick={() => ask(item)}
                                    disabled={running}
                                    className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50"
                                >
                                    {item}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    messages.map((message) => (
                        message.role === 'user' ? (
                            <div key={message.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-blue-400 px-3 py-2 text-white">
                                {message.content}
                            </div>
                        ) : (
                            <AssistantMessage key={message.id} message={message} projectId={projectId} />
                        )
                    ))
                )}
            </div>

            <div className="shrink-0 border-t border-gray-100 p-3">
                <form
                    className="relative"
                    onSubmit={(event) => {
                        event.preventDefault()
                        ask(question)
                    }}
                >
                    <input
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-3 pr-11 text-sm outline-none transition-shadow placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-gray-100"
                        placeholder={activePath ? `询问 ${activePath.split('/').pop()}` : '输入你的问题'}
                        disabled={running}
                    />
                    {running && activeTask ? (
                        <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            onClick={() => cancelTask(activeTask.id)}
                            className="absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2 rounded-lg border-red-100 text-red-600 hover:bg-red-50"
                            aria-label="停止"
                        >
                            <Square className="h-3.5 w-3.5" />
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            size="icon"
                            disabled={!question.trim()}
                            className="absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2 rounded-lg bg-blue-400 text-white hover:bg-blue-700"
                            aria-label="发送"
                        >
                            <Send className="h-3.5 w-3.5" />
                        </Button>
                    )}
                </form>
            </div>
        </>
    )

    if (embedded) {
        return <div className="flex h-full min-h-0 flex-col bg-white">{content}</div>
    }

    return (
        <aside className="flex h-full w-[min(26rem,92vw)] shrink-0 flex-col border-l border-gray-100 bg-white">
            {content}
        </aside>
    )
}
