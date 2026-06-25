'use client'

import { useState, useRef, useCallback, useMemo, useEffect } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import {
    BookOpen,
    Bot,
    ChevronDown,
    ChevronUp,
    Code2,
    Database,
    FileCode,
    GitBranch,
    Loader2,
    MessageSquare,
    Pin,
    RefreshCw,
    Search,
    Send,
    Sparkles,
    Square,
    WifiOff,
    Wrench,
    AlertTriangle,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { QAResponse, QASource, PipelineMetadata, TokenUsage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useI18n } from '@/lib/i18n'
import { toast } from 'sonner'
import { useTaskStore, type QAMessage } from '@/stores/useTaskStore'

interface ChainStep {
    name: string
    channel: 'vector' | 'graph' | 'cypher' | 'llm' | 'rerank' | 'tool'
    hitCount?: number
    confidence?: number
    detail?: string
    durationMs?: number
}

interface ToolStep {
    toolName: string
    reasoning: string
    status: 'running' | 'success' | 'failed'
    output?: string
    error?: string
    durationMs?: number
}

interface QAGraphNode {
    id: string
    type: string
    name: string
    properties?: Record<string, unknown>
}

interface QAGraphEdge {
    source: string
    target: string
    type: string
}

interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    question?: string
    sources?: QASource[]
    error?: string
    loading?: boolean
    // Agent thinking/tool steps
    thinking?: string
    toolSteps?: ToolStep[]
    // Cypher query results
    cypher?: string
    columns?: string[]
    rows?: unknown[][]
    totalRows?: number
    // Token usage
    usage?: TokenUsage
    // Enhanced execution chain info
    chain?: {
        steps: ChainStep[]
        duration?: number
    }
    // Graph data from QA response
    graph?: { nodes: QAGraphNode[]; edges: QAGraphEdge[] }
}

function CollapsibleSection({ title, icon, children, defaultOpen = false }: {
    title: string
    icon: React.ReactNode
    children: React.ReactNode
    defaultOpen?: boolean
}) {
    const [open, setOpen] = useState(defaultOpen)
    return (
        <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="flex w-full items-center gap-2 bg-neutral-50/70 px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500 transition-colors hover:bg-neutral-100"
            >
                {icon}
                {title}
                {open ? <ChevronUp className="ml-auto h-3 w-3" /> : <ChevronDown className="ml-auto h-3 w-3" />}
            </button>
            {open && <div className="border-t border-black/[0.06] px-3 py-2">{children}</div>}
        </div>
    )
}

function SourceCard({ source, projectId }: { source: QASource; projectId: string }) {
    return (
        <Link
            href={`/codesets/${projectId}/files?path=${encodeURIComponent(source.file)}&line=${source.start_line}`}
            className="block rounded-lg border border-black/[0.07] bg-white p-3 transition-colors hover:border-black/15 hover:bg-neutral-50"
        >
            <div className="flex items-center gap-2">
                <FileCode className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                <span className="truncate text-xs font-medium text-neutral-950">{source.name}</span>
                <Tag label={source.entity_type} variant="neutral" className="shrink-0" />
                <span className="ml-auto text-[10px] tabular-nums text-neutral-500">
                    {(source.score * 100).toFixed(0)}%
                </span>
            </div>
            {source.file && (
                <div className="mt-1 truncate text-[11px] text-neutral-500">
                    {source.file}
                    {source.start_line > 0 && `:${source.start_line}-${source.end_line}`}
                </div>
            )}
            {source.qualified_name && (
                <div className="mt-0.5 truncate font-mono text-[10px] text-neutral-400">
                    {source.qualified_name}
                </div>
            )}
        </Link>
    )
}

const CHANNEL_CONFIG: Record<string, { icon: typeof Search; color: string; bg: string }> = {
    vector: { icon: Database, color: 'text-green-600', bg: 'bg-green-500/10' },
    keyword: { icon: Search, color: 'text-blue-600', bg: 'bg-blue-500/10' },
    graph: { icon: GitBranch, color: 'text-violet-600', bg: 'bg-violet-500/10' },
    cypher: { icon: Code2, color: 'text-neutral-700', bg: 'bg-neutral-100' },
    llm: { icon: Bot, color: 'text-slate-700', bg: 'bg-slate-100' },
    rerank: { icon: BookOpen, color: 'text-cyan-600', bg: 'bg-cyan-500/10' },
    context: { icon: FileCode, color: 'text-teal-600', bg: 'bg-teal-500/10' },
    tool: { icon: Wrench, color: 'text-rose-600', bg: 'bg-rose-500/10' },
}

function ExecutionChain({ chain, locale }: { chain: { steps: ChainStep[]; duration?: number }; locale: string }) {
    const zh = locale === 'zh'
    return (
        <CollapsibleSection
            title={`${zh ? '执行链路' : 'Execution Chain'} (${chain.steps.length} ${zh ? '步' : 'steps'})`}
            icon={<GitBranch className="h-3 w-3" />}
            defaultOpen
        >
            <div className="space-y-1.5">
                {chain.steps.map((step, i) => {
                    const cfg = CHANNEL_CONFIG[step.channel] || CHANNEL_CONFIG.llm
                    const Icon = cfg.icon
                    return (
                        <div key={i} className="rounded-lg border border-black/[0.07] bg-white px-2.5 py-1.5">
                            <div className="flex items-center gap-2 text-xs">
                                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${cfg.bg} shrink-0`}>
                                    <Icon className={`h-3 w-3 ${cfg.color}`} />
                                </span>
                                <span className="font-medium text-neutral-950">{step.name}</span>
                                {step.hitCount !== undefined && step.hitCount > 0 && (
                                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                                        {step.hitCount} {zh ? '命中' : 'hits'}
                                    </Badge>
                                )}
                                {step.confidence !== undefined && (
                                    <span className="ml-auto text-[10px] text-neutral-500">
                                        {(step.confidence * 100).toFixed(0)}%
                                    </span>
                                )}
                                {step.durationMs !== undefined && (
                                    <span className="text-[10px] text-neutral-500">
                                        {step.durationMs}ms
                                    </span>
                                )}
                            </div>
                            {step.detail && (
                                <p className="mt-1 pl-7 text-[11px] text-neutral-500">{step.detail}</p>
                            )}
                        </div>
                    )
                })}
                {/* Connection lines between steps */}
                {chain.duration !== undefined && (
                    <div className="mt-1.5 flex items-center justify-between border-t border-black/[0.06] pt-1.5">
                        <span className="text-[10px] font-medium text-neutral-500">
                            {zh ? '总耗时' : 'Total'}
                        </span>
                        <span className="text-[10px] font-medium text-neutral-950">
                            {chain.duration}ms
                        </span>
                    </div>
                )}
            </div>
        </CollapsibleSection>
    )
}

function AgentToolSteps({ steps, locale }: { steps: ToolStep[]; locale: string }) {
    const zh = locale === 'zh'
    if (steps.length === 0) return null
    return (
        <CollapsibleSection
            title={`${zh ? '工具调用' : 'Tool Calls'} (${steps.length} ${zh ? '步' : 'steps'})`}
            icon={<Wrench className="h-3 w-3" />}
            defaultOpen
        >
            <div className="space-y-1.5">
                {steps.map((step, i) => (
                    <div key={i} className="rounded-lg border border-black/[0.07] bg-white px-2.5 py-1.5">
                        <div className="flex items-center gap-2 text-xs">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/10 shrink-0">
                                <Wrench className="h-3 w-3 text-rose-600" />
                            </span>
                            <span className="font-mono font-medium text-neutral-950">{step.toolName}</span>
                            <Badge variant={step.status === 'success' ? 'secondary' : step.status === 'running' ? 'default' : 'destructive'} className="text-[9px] px-1.5 py-0">
                                {step.status === 'running' ? (zh ? '执行中' : 'Running') : step.status === 'success' ? (zh ? '成功' : 'OK') : (zh ? '失败' : 'Failed')}
                            </Badge>
                            {step.durationMs !== undefined && step.durationMs > 0 && (
                                <span className="ml-auto text-[10px] text-neutral-500">{step.durationMs}ms</span>
                            )}
                        </div>
                        {step.reasoning && (
                            <p className="mt-1 pl-7 text-[11px] italic text-neutral-500">{step.reasoning}</p>
                        )}
                        {step.output && (
                            <details className="mt-1 pl-7">
                                <summary className="cursor-pointer text-[10px] text-neutral-500 hover:text-neutral-950">
                                    {zh ? '查看输出' : 'View output'}
                                </summary>
                                <pre className="mt-1 max-h-[150px] overflow-auto rounded-md bg-neutral-50 p-2 text-[10px] whitespace-pre-wrap break-all text-neutral-950">
                                    {step.output}
                                </pre>
                            </details>
                        )}
                        {step.error && (
                            <p className="mt-1 pl-7 text-[11px] text-red-500">{step.error}</p>
                        )}
                    </div>
                ))}
            </div>
        </CollapsibleSection>
    )
}

function QAGraphPanel({ graph, locale }: {
    graph: { nodes: QAGraphNode[]; edges: QAGraphEdge[] }
    locale: string
}) {
    const zh = locale === 'zh'

    // Convert QA graph data to KGNode/KGEdge format
    const kgNodes = graph.nodes.map(n => ({
        id: n.id,
        label: n.properties?.qualified_name as string || n.name || n.id,
        displayLabel: n.name || n.id,
        package: (n.properties?.package as string) || 'unknown',
        type: n.type,
    }))
    const kgEdges = graph.edges.map(e => ({
        source: e.source,
        target: e.target,
        label: e.type || 'RELATED',
    }))

    return (
        <CollapsibleSection
            title={zh ? `关系图谱 (${graph.nodes.length} 节点)` : `Graph (${graph.nodes.length} nodes)`}
            icon={<GitBranch className="h-3 w-3" />}
            defaultOpen={true}
        >
            <div className="rounded-lg border border-black/[0.07] bg-white" style={{ height: 300 }}>
                <QAGraphRendererLazy nodes={kgNodes} edges={kgEdges} />
            </div>
            <p className="mt-1 text-[10px] text-neutral-500">
                {zh ? '可拖拽、缩放查看图谱' : 'Drag and zoom to explore'}
            </p>
        </CollapsibleSection>
    )
}

/** Lazy-loaded graph renderer to avoid SSR issues with G6 */
function QAGraphRendererLazy({ nodes, edges }: { nodes: any[]; edges: any[] }) {
    const [GraphComponent, setGraphComponent] = useState<any>(null)

    if (!GraphComponent) {
        // Dynamic import
        import('@/components/kg-graph').then(mod => {
            setGraphComponent(() => mod.KGGraphRenderer)
        })
        return (
            <div className="flex h-full items-center justify-center text-xs text-neutral-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading graph...
            </div>
        )
    }

    return <GraphComponent nodes={nodes} edges={edges} layout={{ type: 'dagre', rankdir: 'LR', nodesep: 30, ranksep: 50 }} />
}

function QueryResultsTable({ columns, rows, totalRows, locale }: {
    columns: string[]
    rows: unknown[][]
    totalRows: number
    locale: string
}) {
    const zh = locale === 'zh'
    return (
        <CollapsibleSection
            title={`${zh ? '查询结果' : 'Query Results'} (${totalRows} ${zh ? '行' : 'rows'})`}
            icon={<Database className="h-3 w-3" />}
            defaultOpen
        >
            <div className="max-h-[300px] overflow-auto rounded-lg border border-black/[0.07]">
                <table className="w-full border-collapse text-xs">
                    <thead className="bg-neutral-50">
                        <tr>
                            {columns.map((col, i) => (
                                <th key={i} className="whitespace-nowrap border-b border-black/[0.06] px-2 py-1.5 text-left font-medium text-neutral-500">
                                    {col}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                        {rows.map((row, i) => (
                            <tr key={i} className="transition-colors hover:bg-neutral-50/70">
                                {row.map((cell, j) => (
                                    <td key={j} className="max-w-[300px] truncate whitespace-nowrap px-2 py-1.5 text-neutral-950">
                                        {cell === null || cell === undefined ? (
                                            <span className="italic text-neutral-400">null</span>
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
            {totalRows > rows.length && (
                <p className="mt-1.5 text-[10px] text-neutral-500">
                    {zh ? `显示前 ${rows.length} 行，共 ${totalRows} 行` : `Showing ${rows.length} of ${totalRows} rows`}
                </p>
            )}
        </CollapsibleSection>
    )
}

function classifyError(error: string, zh: boolean): { icon: typeof AlertTriangle; label: string; suggestion: string } {
    const lower = error.toLowerCase()
    if (lower.includes('network') || lower.includes('fetch') || lower.includes('failed to fetch') || lower.includes('eof') || lower.includes('connection')) {
        return {
            icon: WifiOff,
            label: zh ? '网络错误' : 'Network Error',
            suggestion: zh ? '请检查网络连接后重试' : 'Please check your network connection and retry',
        }
    }
    if (lower.includes('timeout') || lower.includes('deadline') || lower.includes('context canceled')) {
        return {
            icon: Loader2,
            label: zh ? '请求超时' : 'Request Timeout',
            suggestion: zh ? '请求处理时间过长，请稍后重试' : 'The request took too long, please try again later',
        }
    }
    return {
        icon: AlertTriangle,
        label: zh ? '请求失败' : 'Request Failed',
        suggestion: zh ? '请稍后重试，如问题持续请联系管理员' : 'Please try again later. Contact admin if the issue persists',
    }
}

function ChatMessageBubble({ msg, projectId, locale, onPinToAgent, onSaveAsDeck, onRetry }: {
    msg: ChatMessage
    projectId: string
    locale: string
    onPinToAgent: (msg: ChatMessage) => void
    onSaveAsDeck: (msg: ChatMessage) => void
    onRetry?: (question: string) => void
}) {
    const zh = locale === 'zh'

    if (msg.role === 'user') {
        return (
            <div className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl rounded-br-md bg-black px-4 py-2.5 text-sm text-white shadow-sm">
                    {msg.content}
                </div>
            </div>
        )
    }

    return (
        <div className="flex justify-start">
            <div className="max-w-[85%] space-y-2">
                {msg.loading && (
                    <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.07] bg-white px-3 py-1.5 text-sm text-neutral-500 shadow-sm">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {msg.thinking || (zh ? '智能分析中...' : 'Analyzing with tools...')}
                    </div>
                )}

                {msg.toolSteps && msg.toolSteps.length > 0 && (
                    <AgentToolSteps steps={msg.toolSteps} locale={locale} />
                )}

                {msg.content && (
                    <div className="rounded-2xl rounded-bl-md border border-black/[0.07] bg-white px-4 py-3 shadow-sm">
                        <MarkdownView markdown={msg.content} compact />
                    </div>
                )}

                {msg.columns && msg.rows && msg.rows.length > 0 && (
                    <QueryResultsTable
                        columns={msg.columns}
                        rows={msg.rows}
                        totalRows={msg.totalRows || msg.rows.length}
                        locale={locale}
                    />
                )}

                {msg.graph && msg.graph.nodes.length > 0 && (
                    <QAGraphPanel graph={msg.graph} locale={locale} />
                )}

                {msg.chain && <ExecutionChain chain={msg.chain} locale={locale} />}

                {msg.sources && msg.sources.length > 0 && (
                    <CollapsibleSection
                        title={zh ? `检索来源 (${msg.sources.length})` : `Sources (${msg.sources.length})`}
                        icon={<Code2 className="h-3 w-3" />}
                    >
                        <div className="grid gap-1.5">
                            {msg.sources.map((s, i) => (
                                <SourceCard key={i} source={s} projectId={projectId} />
                            ))}
                        </div>
                    </CollapsibleSection>
                )}

                {msg.error && (() => {
                    const errInfo = classifyError(msg.error, zh)
                    const ErrIcon = errInfo.icon
                    return (
                        <div className="rounded-xl border border-red-100 bg-white px-3 py-2.5 shadow-sm">
                            <div className="flex items-center gap-2 text-sm font-medium text-red-700">
                                <ErrIcon className="h-4 w-4 shrink-0" />
                                {errInfo.label}
                            </div>
                            <p className="mt-1 text-xs text-red-600">{errInfo.suggestion}</p>
                            {onRetry && msg.question && (
                                <button
                                    type="button"
                                    onClick={() => onRetry(msg.question!)}
                                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-red-100 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                                >
                                    <RefreshCw className="h-3 w-3" />
                                    {zh ? '重试' : 'Retry'}
                                </button>
                            )}
                        </div>
                    )
                })()}

                {msg.usage && (
                    <div className="flex items-center gap-3 px-1 text-[10px] text-neutral-500">
                        <span>Tokens: {msg.usage.total_tokens.toLocaleString()}</span>
                        <span className="text-neutral-400">
                            (prompt {msg.usage.prompt_tokens.toLocaleString()} + completion {msg.usage.completion_tokens.toLocaleString()})
                        </span>
                    </div>
                )}

                {/* Pin to Agent + Save as Deck */}
                {!msg.loading && msg.content && (
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => onSaveAsDeck(msg)}
                            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                            title={zh ? '保存为 Agent 卡组' : 'Save as Agent Deck'}
                        >
                            <Wrench className="h-3 w-3" />
                            {zh ? '保存为卡组' : 'Save as Deck'}
                        </button>
                        <button
                            type="button"
                            onClick={() => onPinToAgent(msg)}
                            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                            title={zh ? '固定为 Agent 卡组' : 'Pin as Agent Card'}
                        >
                            <Pin className="h-3 w-3" />
                            {zh ? '固定到Agent卡组' : 'Pin to Agent Cards'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}

// Build execution chain from real pipeline data, with frontend fallback
function buildExecutionChain(result: QAResponse, zh: boolean): ChainStep[] {
    // If backend returned real pipeline metadata, use it directly
    if (result.pipeline?.steps && result.pipeline.steps.length > 0) {
        return result.pipeline.steps.map(step => ({
            name: step.name,
            channel: step.channel as ChainStep['channel'],
            hitCount: step.hit_count,
            confidence: step.confidence,
            durationMs: step.duration_ms,
            detail: step.detail,
        }))
    }

    // Fallback: infer from response data (for backward compatibility)
    const steps: ChainStep[] = []
    const sourcesCount = result.sources?.length || 0
    if (sourcesCount > 0) {
        const avgScore = result.sources!.reduce((sum, s) => sum + s.score, 0) / sourcesCount
        steps.push({
            name: zh ? '向量语义检索' : 'Vector semantic retrieval',
            channel: 'vector',
            hitCount: sourcesCount,
            confidence: avgScore,
        })
    }
    steps.push({
        name: zh ? '知识图谱查询' : 'Knowledge graph query',
        channel: 'graph',
    })
    if (result.cypher) {
        steps.push({
            name: zh ? 'Cypher 生成与执行' : 'Cypher generation & execution',
            channel: 'cypher',
            detail: result.cypher,
        })
    }
    if (sourcesCount > 1) {
        steps.push({
            name: zh ? '多路召回重排' : 'Multi-path re-ranking',
            channel: 'rerank',
            hitCount: sourcesCount,
        })
    }
    steps.push({
        name: zh ? 'LLM 综合推理' : 'LLM synthesis & reasoning',
        channel: 'llm',
    })
    return steps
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
    const zh = locale === 'zh'

    const [question, setQuestion] = useState('')
    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Global task store — SSE connections survive navigation
    const tasks = useTaskStore(s => s.tasks)
    const startQATask = useTaskStore(s => s.startQATask)
    const cancelTask = useTaskStore(s => s.cancelTask)

    // Find the active or most recent QA task for this project
    const activeTask = useMemo(() => {
        const projectTasks = Object.values(tasks)
            .filter(t => t.type === 'qa' && t.projectId === projectId)
            .sort((a, b) => b.createdAt - a.createdAt)
        return projectTasks[0] || null
    }, [tasks, projectId])

    const messages: ChatMessage[] = useMemo(() => {
        if (!activeTask?.messages) return []
        // Map QAMessage to ChatMessage (compatible types)
        return activeTask.messages as unknown as ChatMessage[]
    }, [activeTask?.messages])

    const isLoading = activeTask?.status === 'running'

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const scrollToBottom = useCallback(() => {
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    }, [])

    // Auto-scroll when messages update (works across navigation)
    useEffect(() => {
        if (messages.length > 0) scrollToBottom()
    }, [messages, scrollToBottom])

    // Build conversation history from messages for the backend
    const buildHistory = useCallback((msgs: ChatMessage[]): { role: string; content: string }[] => {
        return msgs
            .filter(m => m.content && !m.loading && !m.error)
            .map(m => ({ role: m.role, content: m.content }))
    }, [])

    const handleAsk = (q?: string) => {
        const text = (q || question).trim()
        if (!text || isLoading) return

        const history = buildHistory(messages)
        const existingMessages = messages.filter(m => !m.loading) as unknown as QAMessage[]

        startQATask(projectId, text, history, existingMessages)
        setQuestion('')
        scrollToBottom()
    }

    const handleCancel = () => {
        if (activeTask) cancelTask(activeTask.id)
    }

    const handlePinToAgent = (msg: ChatMessage) => {
        // Find the user question that precedes this assistant message
        const msgIndex = messages.findIndex(m => m.id === msg.id)
        const userMsg = msgIndex > 0 ? messages[msgIndex - 1] : null
        const questionText = userMsg?.role === 'user' ? userMsg.content : msg.question || ''

        const pinnedCard = {
            id: `pinned-${Date.now()}`,
            question: questionText,
            answerPreview: (msg.content || '').slice(0, 200),
            chain: msg.chain,
            sourcesCount: msg.sources?.length || 0,
            timestamp: new Date().toISOString(),
        }

        const storageKey = `pinned-agent-cards-${projectId}`
        const existing = JSON.parse(localStorage.getItem(storageKey) || '[]')
        existing.unshift(pinnedCard)
        localStorage.setItem(storageKey, JSON.stringify(existing))

        toast.success(
            zh ? '已固定到 Agent 卡组' : 'Pinned to Agent Cards',
            {
                action: {
                    label: zh ? '查看' : 'View',
                    onClick: () => window.location.href = `/codesets/${projectId}/agent`,
                },
            }
        )
    }

    const handleSaveAsDeck = (msg: ChatMessage) => {
        const msgIndex = messages.findIndex(m => m.id === msg.id)
        const userMsg = msgIndex > 0 ? messages[msgIndex - 1] : null
        const questionText = userMsg?.role === 'user' ? userMsg.content : msg.question || ''

        if (!questionText.trim()) {
            toast.error(zh ? '没有找到问题内容' : 'No question found')
            return
        }

        const skillName = questionText.length > 40 ? questionText.slice(0, 40) + '...' : questionText
        api.agent.saveQAAsSkill({
            name: skillName,
            question: questionText,
            description: (msg.content || '').slice(0, 200),
        }).then(() => {
            toast.success(
                zh ? '已保存为技能' : 'Saved as a skill',
                {
                    action: {
                        label: zh ? '管理' : 'Manage',
                        onClick: () => window.location.href = `/codesets/${projectId}/agent/decks`,
                    },
                }
            )
        }).catch((err) => {
            toast.error(err instanceof Error ? err.message : 'Failed')
        })
    }

    const exampleQuestions = zh ? EXAMPLE_QUESTIONS_ZH : EXAMPLE_QUESTIONS_EN

    return (
        <div className="space-y-4 pb-8">
            <PageHeader
                title={zh ? '综合智能问答' : 'Comprehensive Q&A'}
                count={project?.name || projectId.slice(0, 12)}
                description={
                    zh
                        ? '集成文档检索、向量语义检索、知识图谱查询、LLM 推理的综合问答入口，显示完整执行链路。'
                        : 'Integrated Q&A combining document retrieval, vector search, knowledge graph queries, and LLM reasoning with full execution chain visibility.'
                }
                action={<Tag label={isLoading ? (zh ? '运行中' : 'Running') : (zh ? '可提问' : 'Ready')} variant="neutral" />}
            />

            {/* Capability indicators */}
            <div className="flex flex-wrap gap-2">
                {[
                    { icon: Bot, label: zh ? 'ReAct 智能体' : 'ReAct Agent', color: 'text-slate-700' },
                    { icon: Wrench, label: zh ? '19+ 分析工具' : '19+ Analysis Tools', color: 'text-rose-600' },
                    { icon: Database, label: zh ? '向量检索' : 'Vector Search', color: 'text-green-600' },
                    { icon: GitBranch, label: zh ? '图谱查询' : 'Graph Query', color: 'text-violet-600' },
                    { icon: MessageSquare, label: zh ? '多轮对话' : 'Multi-turn Chat', color: 'text-blue-600' },
                ].map((cap) => {
                    const Icon = cap.icon
                    return (
                        <div key={cap.label} className="flex h-6 items-center gap-1.5 rounded-full border border-black/[0.06] bg-neutral-50 px-2.5 text-[11px] font-medium text-neutral-600">
                            <Icon className={`h-3 w-3 ${cap.color}`} />
                            <span>{cap.label}</span>
                        </div>
                    )
                })}
            </div>

            <div className="space-y-4">
                <Card className="flex flex-col border-black/[0.07] bg-white shadow-sm">
                    <CardHeader className="p-4 pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm text-neutral-950">
                            <Sparkles className="h-4 w-4 text-neutral-500" />
                            {zh ? '智能代码问答' : 'Intelligent Code Q&A'}
                        </CardTitle>
                        <p className="text-xs leading-5 text-neutral-500">
                            {zh
                                ? 'ReAct 智能体自主调用 19+ 分析工具，深度理解代码结构后给出专业回答，支持多轮对话'
                                : 'ReAct agent autonomously uses 19+ analysis tools, deeply understands code structure, and provides expert answers with multi-turn chat'}
                        </p>
                    </CardHeader>
                    <CardContent className="space-y-3 p-4 pt-0">
                        {messages.length > 0 ? (
                            <div className="max-h-[500px] space-y-3 overflow-auto rounded-xl border border-black/[0.07] bg-neutral-50/60 p-3">
                                {messages.map((msg) => (
                                    <ChatMessageBubble
                                        key={msg.id}
                                        msg={msg}
                                        projectId={projectId}
                                        locale={locale}
                                        onPinToAgent={handlePinToAgent}
                                        onSaveAsDeck={handleSaveAsDeck}
                                        onRetry={(q) => handleAsk(q)}
                                    />
                                ))}
                                <div ref={messagesEndRef} />
                            </div>
                        ) : (
                            <EmptyState
                                icon={<MessageSquare className="h-10 w-10" />}
                                title={zh ? '开始一次代码问答' : 'Start a code Q&A'}
                                description={zh ? '选择一个示例问题，或直接输入你的问题。' : 'Pick an example or type your own question.'}
                                className="px-4 py-8"
                                action={
                                    <div className="flex max-w-3xl flex-wrap justify-center gap-2">
                                        {exampleQuestions.map((q, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                onClick={() => handleAsk(q)}
                                                className="rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                                            >
                                                {q}
                                            </button>
                                        ))}
                                    </div>
                                }
                            />
                        )}

                        <div className="flex gap-2">
                            <input
                                type="text"
                                className="h-9 flex-1 rounded-full border border-black/[0.08] bg-white px-3 text-sm outline-none transition-shadow placeholder:text-neutral-400 focus:border-black/20 focus:ring-2 focus:ring-black/5"
                                placeholder={zh ? '输入你的问题...' : 'Type your question...'}
                                value={question}
                                onChange={(e) => setQuestion(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleAsk() }}
                                disabled={isLoading}
                            />
                            {isLoading ? (
                                <Button onClick={handleCancel} variant="outline" size="sm" className="gap-1.5 rounded-full border-red-100 bg-white text-red-600 hover:bg-red-50 hover:text-red-700">
                                    <Square className="h-3.5 w-3.5" />
                                    {zh ? '停止' : 'Stop'}
                                </Button>
                            ) : (
                                <Button onClick={() => handleAsk()} disabled={!question.trim()} size="sm" className="rounded-full px-3.5">
                                    <Send className="mr-1.5 h-3.5 w-3.5" />
                                    {zh ? '提问' : 'Ask'}
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
