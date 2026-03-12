'use client'

import { useState, useRef, useCallback } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import {
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Copy,
    Check,
    Code2,
    FileCode,
    Loader2,
    MessageSquare,
    Play,
    Send,
    Sparkles,
    Terminal,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { CypherQueryResponse, QAResponse, QASource } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    cypher?: string
    columns?: string[]
    rows?: unknown[][]
    totalRows?: number
    sources?: QASource[]
    error?: string
    loading?: boolean
}

function ResultTable({ columns, rows }: { columns: string[]; rows: unknown[][] }) {
    if (!columns?.length || !rows?.length) return null
    return (
        <div className="mt-3 max-h-[400px] overflow-auto rounded-md border">
            <table className="min-w-full text-xs">
                <thead className="sticky top-0 bg-muted">
                    <tr>
                        {columns.map((col) => (
                            <th key={col} className="border-b px-3 py-2 text-left font-semibold text-foreground">
                                {col}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} className="border-b last:border-b-0 hover:bg-muted/50">
                            {row.map((cell, j) => (
                                <td key={j} className="px-3 py-1.5 text-foreground">
                                    {cell === null || cell === undefined
                                        ? <span className="text-muted-foreground italic">null</span>
                                        : typeof cell === 'object'
                                            ? <pre className="whitespace-pre-wrap text-[11px]">{JSON.stringify(cell, null, 1)}</pre>
                                            : String(cell)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false)
    const handleCopy = () => {
        navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }
    return (
        <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted transition-colors"
        >
            {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
            {copied ? '已复制' : '复制'}
        </button>
    )
}

function CollapsibleSection({ title, icon, children, defaultOpen = false }: {
    title: string
    icon: React.ReactNode
    children: React.ReactNode
    defaultOpen?: boolean
}) {
    const [open, setOpen] = useState(defaultOpen)
    return (
        <div className="rounded-md border">
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 transition-colors"
            >
                {icon}
                {title}
                {open ? <ChevronUp className="ml-auto h-3 w-3" /> : <ChevronDown className="ml-auto h-3 w-3" />}
            </button>
            {open && <div className="border-t px-3 py-2">{children}</div>}
        </div>
    )
}

function SourceCard({ source, projectId }: { source: QASource; projectId: string }) {
    return (
        <Link
            href={`/projects/${projectId}/files?path=${encodeURIComponent(source.file)}&line=${source.start_line}`}
            className="block rounded-md border p-2.5 hover:bg-muted/50 transition-colors"
        >
            <div className="flex items-center gap-2">
                <FileCode className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-xs font-medium text-foreground truncate">{source.name}</span>
                <Badge variant="outline" className="text-[10px] shrink-0">{source.entity_type}</Badge>
                <span className="ml-auto text-[10px] text-muted-foreground">
                    {(source.score * 100).toFixed(0)}%
                </span>
            </div>
            {source.file && (
                <div className="mt-1 text-[11px] text-muted-foreground truncate">
                    {source.file}
                    {source.start_line > 0 && `:${source.start_line}-${source.end_line}`}
                </div>
            )}
            {source.qualified_name && (
                <div className="mt-0.5 text-[10px] text-muted-foreground/70 truncate font-mono">
                    {source.qualified_name}
                </div>
            )}
        </Link>
    )
}

function ChatMessageBubble({ msg, projectId, locale, onOpenInConsole }: {
    msg: ChatMessage
    projectId: string
    locale: string
    onOpenInConsole: (cypher: string) => void
}) {
    if (msg.role === 'user') {
        return (
            <div className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                    {msg.content}
                </div>
            </div>
        )
    }

    return (
        <div className="flex justify-start">
            <div className="max-w-[85%] space-y-2">
                {msg.loading && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {locale === 'zh' ? '思考中...' : 'Thinking...'}
                    </div>
                )}

                {msg.content && (
                    <div className="rounded-2xl rounded-bl-md border bg-muted/30 px-4 py-2.5">
                        <div className="whitespace-pre-wrap text-sm text-foreground">{msg.content}</div>
                    </div>
                )}

                {msg.sources && msg.sources.length > 0 && (
                    <CollapsibleSection
                        title={locale === 'zh' ? `检索来源 (${msg.sources.length})` : `Sources (${msg.sources.length})`}
                        icon={<Code2 className="h-3 w-3" />}
                    >
                        <div className="grid gap-1.5">
                            {msg.sources.map((s, i) => (
                                <SourceCard key={i} source={s} projectId={projectId} />
                            ))}
                        </div>
                    </CollapsibleSection>
                )}

                {msg.cypher && (
                    <CollapsibleSection
                        title={locale === 'zh' ? '生成的 Cypher' : 'Generated Cypher'}
                        icon={<Terminal className="h-3 w-3" />}
                    >
                        <div className="flex items-center justify-end gap-2 mb-2">
                            <CopyButton text={msg.cypher} />
                            <button
                                type="button"
                                onClick={() => onOpenInConsole(msg.cypher!)}
                                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted transition-colors"
                            >
                                <Terminal className="h-3 w-3" />
                                {locale === 'zh' ? '在控制台打开' : 'Open in Console'}
                            </button>
                        </div>
                        <pre className="whitespace-pre-wrap rounded bg-zinc-950 px-3 py-2 font-mono text-xs text-emerald-400">
                            {msg.cypher}
                        </pre>
                    </CollapsibleSection>
                )}

                {msg.error && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                        {msg.error}
                    </div>
                )}

                {msg.columns && msg.rows && (
                    <CollapsibleSection
                        title={`${locale === 'zh' ? '查询结果' : 'Query Results'} (${msg.totalRows || 0})`}
                        icon={<Play className="h-3 w-3" />}
                    >
                        <ResultTable columns={msg.columns} rows={msg.rows} />
                    </CollapsibleSection>
                )}
            </div>
        </div>
    )
}

const EXAMPLE_QUESTIONS_ZH = [
    '这个项目有哪些主要的包？',
    '哪个函数被调用次数最多？',
    '项目中有哪些接口定义？',
    '哪些函数是入口函数（没有被其他函数调用）？',
    '项目中有哪些结构体？它们之间有什么关系？',
]

const EXAMPLE_QUESTIONS_EN = [
    'What are the main packages in this project?',
    'Which function has the most calls?',
    'What interfaces are defined in the project?',
    'Which functions are entry points (not called by others)?',
    'What structs exist and how are they related?',
]

export default function QAPage() {
    const { locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string

    // Chat state
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [question, setQuestion] = useState('')
    const [isLoading, setIsLoading] = useState(false)

    // Query console state
    const [cypher, setCypher] = useState('')
    const [queryLoading, setQueryLoading] = useState(false)
    const [queryResult, setQueryResult] = useState<CypherQueryResponse | null>(null)
    const [queryError, setQueryError] = useState('')

    const messagesEndRef = useRef<HTMLDivElement>(null)
    const cypherInputRef = useRef<HTMLTextAreaElement>(null)

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const scrollToBottom = useCallback(() => {
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    }, [])

    const handleAsk = async (q?: string) => {
        const text = (q || question).trim()
        if (!text || isLoading) return

        const userMsg: ChatMessage = {
            id: `user-${Date.now()}`,
            role: 'user',
            content: text,
        }
        const assistantMsg: ChatMessage = {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            content: '',
            loading: true,
        }

        setMessages(prev => [...prev, userMsg, assistantMsg])
        setQuestion('')
        setIsLoading(true)
        scrollToBottom()

        try {
            const result = await api.graph.qa(projectId, text)
            setMessages(prev => prev.map(m =>
                m.id === assistantMsg.id
                    ? {
                        ...m,
                        content: result.answer || '',
                        cypher: result.cypher || undefined,
                        columns: result.columns || undefined,
                        rows: result.rows || undefined,
                        totalRows: result.total_rows,
                        sources: result.sources || undefined,
                        error: result.error || undefined,
                        loading: false,
                    }
                    : m
            ))
        } catch (err: any) {
            setMessages(prev => prev.map(m =>
                m.id === assistantMsg.id
                    ? { ...m, content: '', error: err?.message || '问答请求失败', loading: false }
                    : m
            ))
        } finally {
            setIsLoading(false)
            scrollToBottom()
        }
    }

    const handleQuery = async () => {
        if (!cypher.trim() || queryLoading) return
        setQueryLoading(true)
        setQueryError('')
        setQueryResult(null)
        try {
            const result = await api.graph.query(projectId, cypher.trim())
            setQueryResult(result)
        } catch (err: any) {
            setQueryError(err?.message || '查询执行失败')
        } finally {
            setQueryLoading(false)
        }
    }

    const openInConsole = (cypherText: string) => {
        setCypher(cypherText)
        setTimeout(() => {
            cypherInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            cypherInputRef.current?.focus()
        }, 100)
    }

    const exampleQuestions = locale === 'zh' ? EXAMPLE_QUESTIONS_ZH : EXAMPLE_QUESTIONS_EN

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-auto">
            <div className="mb-4 flex shrink-0 flex-wrap items-end justify-between gap-3 px-1">
                <div>
                    <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Link href={`/projects/${projectId}`} className="hover:text-foreground transition-colors">
                            {project?.name || projectId}
                        </Link>
                        <ChevronRight className="h-3.5 w-3.5" />
                        <span className="text-foreground font-medium">
                            {locale === 'zh' ? '智能问答' : 'Q&A'}
                        </span>
                    </nav>
                    <h1 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
                        {locale === 'zh' ? '知识图谱问答 & 查询' : 'Knowledge Graph Q&A & Query'}
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {locale === 'zh'
                            ? '用自然语言提问，AI 将结合代码知识图谱和语义检索来回答'
                            : 'Ask questions in natural language. AI uses the knowledge graph and semantic retrieval to answer.'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Link href={`/projects/${projectId}/graph`}>
                        <Button variant="outline" size="sm">
                            {locale === 'zh' ? '图谱可视化' : 'Graph View'}
                        </Button>
                    </Link>
                    <Link href={`/projects/${projectId}/graph/catalog`}>
                        <Button variant="outline" size="sm">
                            {locale === 'zh' ? '实体目录' : 'Catalog'}
                        </Button>
                    </Link>
                </div>
            </div>

            <div className="space-y-4">
                {/* Chat Section */}
                <Card className="flex flex-col">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Sparkles className="h-4 w-4 text-primary" />
                            {locale === 'zh' ? 'RAG 智能问答' : 'RAG Q&A'}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground">
                            {locale === 'zh'
                                ? 'AI 结合代码知识图谱 + 语义检索，理解代码结构和设计意图'
                                : 'AI combines knowledge graph + semantic retrieval to understand code structure and design intent'}
                        </p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {/* Messages area */}
                        {messages.length > 0 ? (
                            <div className="max-h-[500px] overflow-auto space-y-3 rounded-md border bg-background/50 p-3">
                                {messages.map((msg) => (
                                    <ChatMessageBubble
                                        key={msg.id}
                                        msg={msg}
                                        projectId={projectId}
                                        locale={locale}
                                        onOpenInConsole={openInConsole}
                                    />
                                ))}
                                <div ref={messagesEndRef} />
                            </div>
                        ) : (
                            /* Example questions when no messages */
                            <div className="rounded-md border bg-muted/20 p-4">
                                <p className="mb-3 text-xs font-medium text-muted-foreground">
                                    {locale === 'zh' ? '试试这些问题：' : 'Try these questions:'}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {exampleQuestions.map((q, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => handleAsk(q)}
                                            className="rounded-full border bg-background px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                        >
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Input */}
                        <div className="flex gap-2">
                            <input
                                type="text"
                                className="flex-1 rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                                placeholder={locale === 'zh'
                                    ? '输入你的问题...'
                                    : 'Type your question...'}
                                value={question}
                                onChange={(e) => setQuestion(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleAsk() }}
                                disabled={isLoading}
                            />
                            <Button onClick={() => handleAsk()} disabled={isLoading || !question.trim()} size="sm">
                                {isLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                                {locale === 'zh' ? '提问' : 'Ask'}
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Cypher Console */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Terminal className="h-4 w-4 text-primary" />
                            {locale === 'zh' ? 'Cypher 查询控制台' : 'Cypher Query Console'}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground">
                            {locale === 'zh'
                                ? '直接编写和执行 Cypher 查询（只读）。查询中可使用 $projectId 引用当前项目。'
                                : 'Write and execute read-only Cypher queries. Use $projectId to reference the current project.'}
                        </p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="relative">
                            <textarea
                                ref={cypherInputRef}
                                className="min-h-[120px] w-full rounded-md border bg-zinc-950 px-4 py-3 font-mono text-sm text-emerald-400 outline-none placeholder:text-zinc-600 focus:border-primary focus:ring-1 focus:ring-primary"
                                placeholder={locale === 'zh'
                                    ? 'MATCH (p:Package)\nWHERE p.project_id = $projectId\nRETURN p.name, p.qualified_name\nLIMIT 20'
                                    : 'MATCH (p:Package)\nWHERE p.project_id = $projectId\nRETURN p.name, p.qualified_name\nLIMIT 20'}
                                value={cypher}
                                onChange={(e) => setCypher(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleQuery()
                                }}
                                disabled={queryLoading}
                            />
                        </div>

                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-muted-foreground">
                                {locale === 'zh' ? 'Ctrl+Enter 执行' : 'Ctrl+Enter to execute'}
                            </span>
                            <Button onClick={handleQuery} disabled={queryLoading || !cypher.trim()} size="sm">
                                {queryLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
                                {locale === 'zh' ? '执行查询' : 'Execute'}
                            </Button>
                        </div>

                        {queryError && (
                            <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                                {queryError}
                            </div>
                        )}

                        {queryResult && (
                            <div>
                                <div className="flex items-center gap-2">
                                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        {locale === 'zh' ? '查询结果' : 'Query Results'}
                                    </h4>
                                    <Badge variant="secondary" className="text-[10px]">
                                        {queryResult.total_rows} {locale === 'zh' ? '行' : 'rows'}
                                    </Badge>
                                </div>
                                <ResultTable columns={queryResult.columns} rows={queryResult.rows} />
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
