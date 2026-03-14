'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown, MessageSquare, Send, Code2, FileText, Loader2, AlertCircle } from 'lucide-react'
import { api, type QASource } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatMessage {
    role: 'user' | 'assistant'
    content: string
    cypher?: string
    rows?: unknown[][]
    columns?: string[]
    sources?: QASource[]
    error?: string
}

// ---------------------------------------------------------------------------
// Example questions
// ---------------------------------------------------------------------------

const EXAMPLE_QUESTIONS_EN = [
    'What are the main packages in this project?',
    'Which functions have the most incoming calls?',
    'Show me all cross-package dependencies.',
    'What are the entry-point functions?',
]

const EXAMPLE_QUESTIONS_ZH = [
    '这个项目有哪些主要的包？',
    '哪些函数的调用次数最多？',
    '展示所有跨包依赖关系。',
    '入口函数有哪些？',
]

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function CypherBlock({ cypher, label }: { cypher: string; label: string }) {
    const [open, setOpen] = useState(false)

    return (
        <div className="mt-3">
            <button
                type="button"
                onClick={() => setOpen(v => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
                <Code2 className="h-3.5 w-3.5" />
                {label}
                <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>
            {open && (
                <pre className="mt-2 overflow-x-auto rounded-md bg-muted/60 p-3 text-xs leading-relaxed font-mono">
                    {cypher}
                </pre>
            )}
        </div>
    )
}

function ResultTable({ columns, rows }: { columns: string[]; rows: unknown[][] }) {
    return (
        <div className="mt-3 overflow-x-auto rounded-md border">
            <table className="w-full text-xs">
                <thead>
                    <tr className="border-b bg-muted/40">
                        {columns.map((col, i) => (
                            <th key={i} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">
                                {col}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, ri) => (
                        <tr key={ri} className="border-b last:border-b-0 hover:bg-muted/20 transition-colors">
                            {row.map((cell, ci) => (
                                <td key={ci} className="px-3 py-2 whitespace-nowrap max-w-[300px] truncate">
                                    {cell == null ? (
                                        <span className="text-muted-foreground italic">null</span>
                                    ) : typeof cell === 'object' ? (
                                        JSON.stringify(cell)
                                    ) : (
                                        String(cell)
                                    )}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function SourcesList({ sources, label }: { sources: QASource[]; label: string }) {
    const [open, setOpen] = useState(false)

    return (
        <div className="mt-3">
            <button
                type="button"
                onClick={() => setOpen(v => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
                <FileText className="h-3.5 w-3.5" />
                {label} ({sources.length})
                <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>
            {open && (
                <div className="mt-2 space-y-1.5">
                    {sources.map((src, i) => (
                        <div
                            key={i}
                            className="rounded-md border bg-muted/30 px-3 py-2 text-xs"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-medium truncate">{src.name}</span>
                                <span className="shrink-0 text-muted-foreground">
                                    score: {src.score.toFixed(2)}
                                </span>
                            </div>
                            <div className="mt-0.5 text-muted-foreground truncate">
                                {src.file}:{src.start_line}-{src.end_line}
                            </div>
                            {src.source && (
                                <pre className="mt-1.5 overflow-x-auto rounded bg-background p-2 text-[11px] leading-relaxed font-mono whitespace-pre-wrap">
                                    {src.source}
                                </pre>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function GraphDbQaPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const codesetId = params.codesetId as string

    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const scrollRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)

    const exampleQuestions = locale === 'zh' ? EXAMPLE_QUESTIONS_ZH : EXAMPLE_QUESTIONS_EN

    // Auto-scroll to bottom when messages change
    useEffect(() => {
        const el = scrollRef.current
        if (el) {
            requestAnimationFrame(() => {
                el.scrollTop = el.scrollHeight
            })
        }
    }, [messages])

    const mutation = useMutation({
        mutationFn: (question: string) => api.graph.qa(codesetId, question),
        onSuccess: (data) => {
            setMessages(prev => [
                ...prev,
                {
                    role: 'assistant',
                    content: data.answer,
                    cypher: data.cypher || undefined,
                    rows: data.rows,
                    columns: data.columns,
                    sources: data.sources,
                    error: data.error || undefined,
                },
            ])
        },
        onError: (error: Error) => {
            setMessages(prev => [
                ...prev,
                {
                    role: 'assistant',
                    content: '',
                    error: error.message || t('graphDb.qaError'),
                },
            ])
        },
    })

    function handleSend(question?: string) {
        const q = (question ?? input).trim()
        if (!q || mutation.isPending) return

        setMessages(prev => [...prev, { role: 'user', content: q }])
        setInput('')
        mutation.mutate(q)
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            handleSend()
        }
    }

    const isEmpty = messages.length === 0

    return (
        <div className="flex h-[calc(100vh-12rem)] flex-col">
            {/* Messages area */}
            <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto px-2 py-4"
            >
                {isEmpty ? (
                    /* ---------- Empty state ---------- */
                    <div className="flex h-full flex-col items-center justify-center gap-6 px-4">
                        <div className="flex flex-col items-center gap-3 text-center">
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                                <MessageSquare className="h-7 w-7 text-primary" />
                            </div>
                            <p className="text-sm text-muted-foreground max-w-md">
                                {t('graphDb.qaEmpty')}
                            </p>
                        </div>

                        <div className="w-full max-w-lg">
                            <p className="mb-3 text-xs font-medium text-muted-foreground text-center">
                                {t('graphDb.qaExamples')}
                            </p>
                            <div className="grid gap-2">
                                {exampleQuestions.map((q, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => handleSend(q)}
                                        disabled={mutation.isPending}
                                        className="rounded-lg border bg-card px-4 py-3 text-left text-sm hover:bg-accent hover:text-accent-foreground transition-colors disabled:opacity-50"
                                    >
                                        {q}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    /* ---------- Message list ---------- */
                    <div className="mx-auto max-w-3xl space-y-4">
                        {messages.map((msg, i) => (
                            <div
                                key={i}
                                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                                {msg.role === 'user' ? (
                                    /* User bubble */
                                    <div className="max-w-[80%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 text-sm">
                                        {msg.content}
                                    </div>
                                ) : (
                                    /* Assistant card */
                                    <Card className="max-w-[90%] p-4">
                                        {msg.error && !msg.content ? (
                                            <div className="flex items-start gap-2 text-sm text-destructive">
                                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                                <span>{msg.error}</span>
                                            </div>
                                        ) : (
                                            <>
                                                {/* Answer text */}
                                                <div className="text-sm leading-relaxed whitespace-pre-wrap">
                                                    {msg.content}
                                                </div>

                                                {/* Error alongside answer */}
                                                {msg.error && (
                                                    <div className="mt-2 flex items-start gap-2 text-xs text-destructive">
                                                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                                        <span>{msg.error}</span>
                                                    </div>
                                                )}

                                                {/* Cypher */}
                                                {msg.cypher && (
                                                    <CypherBlock
                                                        cypher={msg.cypher}
                                                        label={t('graphDb.qaCypher')}
                                                    />
                                                )}

                                                {/* Result table */}
                                                {msg.columns && msg.rows && msg.rows.length > 0 && (
                                                    <div className="mt-3">
                                                        <p className="mb-1.5 text-xs text-muted-foreground">
                                                            {t('graphDb.qaRows', { count: msg.rows.length })}
                                                        </p>
                                                        <ResultTable
                                                            columns={msg.columns}
                                                            rows={msg.rows.slice(0, 50)}
                                                        />
                                                        {msg.rows.length > 50 && (
                                                            <p className="mt-1 text-xs text-muted-foreground">
                                                                ... +{msg.rows.length - 50} more
                                                            </p>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Source references */}
                                                {msg.sources && msg.sources.length > 0 && (
                                                    <SourcesList
                                                        sources={msg.sources}
                                                        label={t('graphDb.qaSources')}
                                                    />
                                                )}
                                            </>
                                        )}
                                    </Card>
                                )}
                            </div>
                        ))}

                        {/* Thinking indicator */}
                        {mutation.isPending && (
                            <div className="flex justify-start">
                                <Card className="px-4 py-3">
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        {t('graphDb.qaThinking')}
                                    </div>
                                </Card>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Input area */}
            <div className="shrink-0 border-t bg-background px-4 py-3">
                <div className="mx-auto flex max-w-3xl items-center gap-2">
                    <input
                        ref={inputRef}
                        type="text"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={mutation.isPending}
                        placeholder={t('graphDb.qaPlaceholder')}
                        className="flex-1 rounded-lg border border-input bg-background px-4 py-2.5 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <Button
                        size="icon"
                        onClick={() => handleSend()}
                        disabled={mutation.isPending || !input.trim()}
                    >
                        <Send className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    )
}
