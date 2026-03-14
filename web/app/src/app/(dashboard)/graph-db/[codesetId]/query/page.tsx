'use client'

import { useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { Clock, Copy, Play, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

const EXAMPLE_QUERIES = [
    { label: 'All node types', cypher: 'MATCH (n) RETURN DISTINCT labels(n) AS type, count(*) AS count ORDER BY count DESC' },
    { label: 'Top functions by calls', cypher: 'MATCH (f:Function)<-[:CALLS]-(caller) RETURN f.name AS name, f.qualified_name AS qualified, count(caller) AS callers ORDER BY callers DESC LIMIT 20' },
    { label: 'Cross-package calls', cypher: 'MATCH (a:Function)-[:CALLS]->(b:Function) WHERE a.package <> b.package RETURN a.package AS from_pkg, b.package AS to_pkg, count(*) AS calls ORDER BY calls DESC LIMIT 20' },
    { label: 'Interface implementations', cypher: 'MATCH (s)-[:IMPLEMENTS]->(i:Interface) RETURN i.name AS interface, s.name AS implementor, s.package AS package ORDER BY i.name LIMIT 30' },
    { label: 'Most imported packages', cypher: 'MATCH (a)-[:IMPORTS]->(p:Package) RETURN p.name AS package, count(a) AS importers ORDER BY importers DESC LIMIT 20' },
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
    const codesetId = params.codesetId as string
    const [cypher, setCypher] = useState('MATCH (n) RETURN n.name AS name, labels(n) AS type LIMIT 25')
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

    const latestResult = history[0]

    const handleCopy = (text: string) => {
        navigator.clipboard.writeText(text)
        toast.success(locale === 'zh' ? '已复制' : 'Copied')
    }

    return (
        <div className="space-y-4">
            {/* Query editor */}
            <div className="rounded-xl border overflow-hidden">
                <div className="flex items-center justify-between bg-muted/30 px-4 py-2 border-b">
                    <span className="text-xs font-medium text-foreground">Cypher Query</span>
                    <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setCypher('')}>
                            <Trash2 className="h-3 w-3" />
                        </Button>
                        <Button size="sm" onClick={() => queryMutation.mutate()} isLoading={queryMutation.isPending}>
                            <Play className="mr-1 h-3 w-3" />
                            {locale === 'zh' ? '执行' : 'Run'}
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
                    <span>{locale === 'zh' ? '执行查询' : 'to run'}</span>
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
                    {queryMutation.error instanceof Error ? queryMutation.error.message : locale === 'zh' ? '查询失败' : 'Query failed'}
                </div>
            )}

            {/* Results */}
            {latestResult && (
                <div className="rounded-xl border overflow-hidden">
                    <div className="flex items-center justify-between bg-muted/30 px-4 py-2 border-b">
                        <div className="flex items-center gap-3">
                            <span className="text-xs font-medium text-foreground">{locale === 'zh' ? '查询结果' : 'Results'}</span>
                            <Badge variant="secondary" className="text-[10px]">{latestResult.total_rows} {locale === 'zh' ? '行' : 'rows'}</Badge>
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
                            {locale === 'zh' ? '查询执行成功，无返回数据' : 'Query executed successfully, no data returned'}
                        </div>
                    )}
                </div>
            )}

            {/* Query history */}
            {history.length > 1 && (
                <div className="rounded-xl border p-4 space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">{locale === 'zh' ? '查询历史' : 'History'}</span>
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
