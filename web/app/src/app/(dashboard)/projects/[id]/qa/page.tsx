'use client'

import { useState, useRef } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import {
    ChevronRight,
    Copy,
    Check,
    Loader2,
    MessageSquare,
    Play,
    Send,
    Terminal,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { CypherQueryResponse, QAResponse } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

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

export default function QAPage() {
    const { locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string

    // QA state
    const [question, setQuestion] = useState('')
    const [qaLoading, setQaLoading] = useState(false)
    const [qaResult, setQaResult] = useState<QAResponse | null>(null)
    const [qaError, setQaError] = useState('')

    // Query console state
    const [cypher, setCypher] = useState('')
    const [queryLoading, setQueryLoading] = useState(false)
    const [queryResult, setQueryResult] = useState<CypherQueryResponse | null>(null)
    const [queryError, setQueryError] = useState('')

    const cypherInputRef = useRef<HTMLTextAreaElement>(null)

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const handleAsk = async () => {
        if (!question.trim() || qaLoading) return
        setQaLoading(true)
        setQaError('')
        setQaResult(null)
        try {
            const result = await api.graph.qa(projectId, question.trim())
            setQaResult(result)
        } catch (err: any) {
            setQaError(err?.message || '问答请求失败')
        } finally {
            setQaLoading(false)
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
                            ? '用自然语言提问，或直接编写 Cypher 查询图数据库'
                            : 'Ask questions in natural language, or write Cypher queries directly'}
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
                {/* LLM Q&A Section */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <MessageSquare className="h-4 w-4 text-primary" />
                            {locale === 'zh' ? 'LLM 智能问答' : 'LLM Q&A'}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground">
                            {locale === 'zh'
                                ? '输入自然语言问题，AI 将自动生成 Cypher 查询并返回结果'
                                : 'Enter a question in natural language. AI will generate and run a Cypher query.'}
                        </p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex gap-2">
                            <input
                                type="text"
                                className="flex-1 rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                                placeholder={locale === 'zh'
                                    ? '例如：这个项目有哪些包？哪个函数被调用次数最多？'
                                    : 'E.g.: What packages are in this project? Which function has the most calls?'}
                                value={question}
                                onChange={(e) => setQuestion(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleAsk() }}
                                disabled={qaLoading}
                            />
                            <Button onClick={handleAsk} disabled={qaLoading || !question.trim()} size="sm">
                                {qaLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                                {locale === 'zh' ? '提问' : 'Ask'}
                            </Button>
                        </div>

                        {qaError && (
                            <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                                {qaError}
                            </div>
                        )}

                        {qaResult && (
                            <div className="space-y-3">
                                {/* LLM Answer */}
                                {qaResult.answer && (
                                    <div className="rounded-md border bg-muted/30 p-3">
                                        <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                            {locale === 'zh' ? 'AI 回答' : 'AI Answer'}
                                        </h4>
                                        <div className="whitespace-pre-wrap text-sm text-foreground">
                                            {qaResult.answer}
                                        </div>
                                    </div>
                                )}

                                {/* Generated Cypher */}
                                {qaResult.cypher && (
                                    <div className="rounded-md border bg-zinc-950 p-3">
                                        <div className="mb-2 flex items-center justify-between">
                                            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                                                {locale === 'zh' ? '生成的 Cypher' : 'Generated Cypher'}
                                            </h4>
                                            <div className="flex items-center gap-2">
                                                <CopyButton text={qaResult.cypher} />
                                                <button
                                                    type="button"
                                                    onClick={() => openInConsole(qaResult.cypher)}
                                                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
                                                >
                                                    <Terminal className="h-3 w-3" />
                                                    {locale === 'zh' ? '在控制台打开' : 'Open in Console'}
                                                </button>
                                            </div>
                                        </div>
                                        <pre className="whitespace-pre-wrap font-mono text-xs text-emerald-400">
                                            {qaResult.cypher}
                                        </pre>
                                    </div>
                                )}

                                {/* Query Error */}
                                {qaResult.error && (
                                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                                        {qaResult.error}
                                    </div>
                                )}

                                {/* Query Results */}
                                {qaResult.columns && qaResult.rows && (
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                {locale === 'zh' ? '查询结果' : 'Query Results'}
                                            </h4>
                                            <Badge variant="secondary" className="text-[10px]">
                                                {qaResult.total_rows} {locale === 'zh' ? '行' : 'rows'}
                                            </Badge>
                                        </div>
                                        <ResultTable columns={qaResult.columns} rows={qaResult.rows} />
                                    </div>
                                )}
                            </div>
                        )}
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
