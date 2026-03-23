'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { Clock, Copy, Loader2, Play, RotateCcw, Send, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'
import { GraphModuleNav } from '@/components/graph-module-nav'

const EXAMPLE_QUERIES = [
    { label: 'All node types', cypher: 'MATCH (n) RETURN DISTINCT labels(n) AS type, count(*) AS count ORDER BY count DESC' },
    { label: 'Top functions by calls', cypher: 'MATCH (f:Function)<-[:CALLS]-(caller) RETURN f.name AS name, f.qualified_name AS qualified, count(caller) AS callers ORDER BY callers DESC LIMIT 20' },
    { label: 'Cross-package calls', cypher: 'MATCH (a:Function)-[:CALLS]->(b:Function) WHERE a.package <> b.package RETURN a.package AS from_pkg, b.package AS to_pkg, count(*) AS calls ORDER BY calls DESC LIMIT 20' },
    { label: 'Interface implementations', cypher: 'MATCH (s)-[:IMPLEMENTS]->(i:Interface) RETURN i.name AS interface, s.name AS implementor, s.package AS package ORDER BY i.name LIMIT 30' },
    { label: 'Most imported packages', cypher: 'MATCH (a)-[:IMPORTS]->(p:Package) RETURN p.name AS package, count(a) AS importers ORDER BY importers DESC LIMIT 20' },
]

const EXAMPLE_QUESTIONS_ZH = [
    '查找所有被调用超过5次的函数',
    '哪些包之间存在循环依赖？',
    '列出所有实现了某个接口的结构体',
    '找出入度最高的前10个函数',
]

const EXAMPLE_QUESTIONS_EN = [
    'Find all functions called more than 5 times',
    'Which packages have circular dependencies?',
    'List all structs implementing an interface',
    'Find the top 10 functions by in-degree',
]

interface QueryResult {
    cypher: string
    columns: string[]
    rows: unknown[][]
    total_rows: number
    duration?: number
}

export default function GraphDbQueryPage() {
    const { locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string
    const zh = locale === 'zh'

    // Text2Cypher state
    const [question, setQuestion] = useState('')
    const [generatingCypher, setGeneratingCypher] = useState(false)

    // Cypher console state
    const [cypher, setCypher] = useState('')
    const [history, setHistory] = useState<QueryResult[]>([])

    const queryMutation = useMutation({
        mutationFn: async () => {
            const start = performance.now()
            const result = await api.graph.query(codesetId, cypher)
            const duration = Math.round(performance.now() - start)
            return { ...result, cypher, duration }
        },
        onSuccess: (data) => {
            setHistory(prev => [data, ...prev].slice(0, 10))
        },
    })

    const handleText2Cypher = async (q?: string) => {
        const text = (q || question).trim()
        if (!text || generatingCypher) return
        setGeneratingCypher(true)
        try {
            const result = await api.graph.qa(codesetId, text)
            if (result.cypher) {
                setCypher(result.cypher)
                toast.success(zh ? 'Cypher 已生成，点击执行' : 'Cypher generated, click Run to execute')
            } else if (result.answer) {
                toast.info(result.answer)
            }
        } catch (err: any) {
            toast.error(err?.message || (zh ? '生成失败' : 'Generation failed'))
        } finally {
            setGeneratingCypher(false)
            setQuestion('')
        }
    }

    const latestResult = history[0]

    const handleCopy = (text: string) => {
        navigator.clipboard.writeText(text)
        toast.success(zh ? '已复制' : 'Copied')
    }

    const exampleQuestions = zh ? EXAMPLE_QUESTIONS_ZH : EXAMPLE_QUESTIONS_EN

    return (
        <div className="space-y-4">
            <GraphModuleNav codesetId={codesetId} />

            {/* Text2Cypher input */}
            <div className="rounded-xl border overflow-hidden">
                <div className="flex items-center gap-2 bg-gradient-to-r from-purple-500/10 to-blue-500/10 px-4 py-3 border-b">
                    <Sparkles className="h-4 w-4 text-purple-600" />
                    <span className="text-sm font-medium text-foreground">
                        {zh ? 'Text2Cypher — 自然语言生成查询' : 'Text2Cypher — Natural Language to Query'}
                    </span>
                </div>
                <div className="p-4 space-y-3">
                    <p className="text-xs text-muted-foreground">
                        {zh
                            ? '用自然语言描述你的查询意图，AI 将自动生成 Cypher 语句到下方控制台'
                            : 'Describe your query in natural language. AI will generate Cypher into the console below.'}
                    </p>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            className="flex-1 rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                            placeholder={zh ? '例如：查找所有被调用超过5次的函数' : 'e.g. Find all functions called more than 5 times'}
                            value={question}
                            onChange={(e) => setQuestion(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleText2Cypher() }}
                            disabled={generatingCypher}
                        />
                        <Button onClick={() => handleText2Cypher()} disabled={generatingCypher || !question.trim()} size="sm">
                            {generatingCypher ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                            {zh ? '生成' : 'Generate'}
                        </Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {exampleQuestions.map((q, i) => (
                            <button
                                key={i}
                                type="button"
                                onClick={() => handleText2Cypher(q)}
                                disabled={generatingCypher}
                                className="rounded-full border bg-background px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                            >
                                {q}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Cypher Query Console */}
            <div className="rounded-xl border overflow-hidden">
                <div className="flex items-center justify-between bg-muted/30 px-4 py-2 border-b">
                    <span className="text-xs font-medium text-foreground">
                        {zh ? 'Cypher 查询控制台' : 'Cypher Query Console'}
                    </span>
                    <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setCypher('')}>
                            <Trash2 className="h-3 w-3" />
                        </Button>
                        <Button size="sm" onClick={() => queryMutation.mutate()} isLoading={queryMutation.isPending} disabled={!cypher.trim()}>
                            <Play className="mr-1 h-3 w-3" />
                            {zh ? '执行' : 'Run'}
                        </Button>
                    </div>
                </div>
                <textarea
                    className="w-full min-h-[120px] bg-zinc-950 p-4 font-mono text-sm text-zinc-100 outline-none resize-none placeholder:text-zinc-500"
                    value={cypher}
                    onChange={(e) => setCypher(e.target.value)}
                    placeholder="MATCH (n) RETURN n LIMIT 25"
                    onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault()
                            queryMutation.mutate()
                        }
                    }}
                />
                <div className="flex items-center gap-2 border-t bg-muted/20 px-4 py-1.5 text-[10px] text-muted-foreground">
                    <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono">Ctrl+Enter</kbd>
                    <span>{zh ? '执行查询' : 'to run'}</span>
                </div>
            </div>

            {/* Example queries */}
            <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_QUERIES.map((q, i) => (
                    <button
                        key={i}
                        type="button"
                        onClick={() => setCypher(q.cypher)}
                        className="rounded-md border bg-muted/50 px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    >
                        {q.label}
                    </button>
                ))}
            </div>

            {/* Error */}
            {queryMutation.error && (
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                    {queryMutation.error instanceof Error ? queryMutation.error.message : zh ? '查询失败' : 'Query failed'}
                </div>
            )}

            {/* Results */}
            {latestResult && (
                <div className="rounded-xl border overflow-hidden">
                    <div className="flex items-center justify-between bg-muted/30 px-4 py-2 border-b">
                        <div className="flex items-center gap-3">
                            <span className="text-xs font-medium text-foreground">{zh ? '查询结果' : 'Results'}</span>
                            <Badge variant="secondary" className="text-[10px]">{latestResult.total_rows} {zh ? '行' : 'rows'}</Badge>
                            {latestResult.duration && (
                                <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                    <Clock className="h-3 w-3" />
                                    {latestResult.duration}ms
                                </span>
                            )}
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => handleCopy(JSON.stringify(latestResult.rows, null, 2))}>
                            <Copy className="h-3 w-3" />
                        </Button>
                    </div>

                    {latestResult.columns.length > 0 && latestResult.rows.length > 0 ? (
                        <div className="overflow-auto max-h-[500px]">
                            <table className="w-full text-sm">
                                <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                                    <tr className="border-b">
                                        {latestResult.columns.map((col, i) => (
                                            <th key={i} className="px-4 py-2 text-left text-xs font-medium text-muted-foreground whitespace-nowrap">{col}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {latestResult.rows.map((row, ri) => (
                                        <tr key={ri} className="border-b border-border/50 hover:bg-muted/30">
                                            {row.map((cell, ci) => (
                                                <td key={ci} className="px-4 py-2 font-mono text-xs text-foreground max-w-[300px] truncate">
                                                    {cell === null ? <span className="text-muted-foreground italic">null</span> : typeof cell === 'object' ? JSON.stringify(cell) : String(cell)}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="p-6 text-center text-sm text-muted-foreground">
                            {zh ? '查询执行成功，无返回数据' : 'Query executed successfully, no data returned'}
                        </div>
                    )}
                </div>
            )}

            {/* Query history */}
            {history.length > 1 && (
                <div className="rounded-xl border p-4 space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">{zh ? '查询历史' : 'History'}</span>
                        <button type="button" onClick={() => setHistory([])} className="text-[11px] text-muted-foreground hover:text-foreground">
                            <RotateCcw className="h-3 w-3" />
                        </button>
                    </div>
                    {history.slice(1).map((h, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => setCypher(h.cypher)}
                            className="flex w-full items-center gap-3 rounded-lg bg-muted/30 px-3 py-2 text-left text-xs transition-colors hover:bg-muted"
                        >
                            <span className="flex-1 min-w-0 font-mono text-foreground truncate">{h.cypher}</span>
                            <span className="shrink-0 text-muted-foreground">{h.total_rows} rows</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
