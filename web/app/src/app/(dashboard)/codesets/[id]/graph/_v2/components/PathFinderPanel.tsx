'use client'

// V2 PathFinder：选择起点 / 终点 → 调 api.graph.analysis.callPath → 路径节点列表
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { X, Route, ArrowRight, ArrowUpDown, Loader2, AlertTriangle, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api, type AnalysisCallPath, type AnalysisEntity } from '@/lib/api'
import type { KGNode } from '../lib/types'

// ── fuzzy match（与 SearchBox 同源；为保持独立性内嵌一份）──
function fuzzyScore(target: string, query: string): number {
    if (!query || !target) return 0
    const t = target.toLowerCase(); const q = query.toLowerCase()
    if (t === q) return 100
    if (t.startsWith(q)) return 80
    const i = t.indexOf(q)
    if (i >= 0) return Math.max(60 - i, 10)
    return 0
}
function scoreNode(n: KGNode, q: string): number {
    return Math.max(
        fuzzyScore(n.displayLabel || n.label, q),
        fuzzyScore(n.label, q) - 5,
        fuzzyScore(n.package || '', q) - 10,
    )
}

interface PathFinderPanelProps {
    projectId: string
    allNodes: KGNode[]
    /** 跳到某个 path 节点 */
    onJumpEntity: (entity: AnalysisEntity) => void
    onClose: () => void
    locale: string
}

type Endpoint = { node: KGNode; entityId: string } | null

export function PathFinderPanel({ projectId, allNodes, onJumpEntity, onClose, locale }: PathFinderPanelProps) {
    const isZh = locale === 'zh'
    const [from, setFrom] = useState<Endpoint>(null)
    const [to, setTo] = useState<Endpoint>(null)
    const [maxDepth, setMaxDepth] = useState(8)
    const [result, setResult] = useState<AnalysisCallPath | null>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const entityIdOf = useCallback((node: KGNode): string => {
        const raw = node.raw as { id?: unknown } | undefined
        return typeof raw?.id === 'string' ? raw.id : node.id
    }, [])

    const handleFind = useCallback(async () => {
        if (!from || !to) return
        setLoading(true); setError(null); setResult(null)
        try {
            const data = await api.graph.analysis.callPath(projectId, from.entityId, to.entityId, maxDepth)
            setResult(data)
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setLoading(false)
        }
    }, [from, to, maxDepth, projectId])

    const handleSwap = useCallback(() => {
        setFrom(to); setTo(from); setResult(null); setError(null)
    }, [from, to])

    const handleClearAll = useCallback(() => {
        setFrom(null); setTo(null); setResult(null); setError(null)
    }, [])

    return (
        <aside className="flex h-full min-h-0 w-[360px] shrink-0 flex-col border-l border-border/40 bg-card">
            <header className="flex shrink-0 items-center justify-between border-b border-border/40 px-4 py-2">
                <div className="flex items-center gap-2">
                    <Route className="h-3.5 w-3.5 text-primary" />
                    <span className="text-sm font-medium text-foreground">
                        {isZh ? '路径分析' : 'Path Finder'}
                    </span>
                </div>
                <button
                    type="button"
                    aria-label={isZh ? '关闭' : 'Close'}
                    onClick={onClose}
                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <div className="space-y-2">
                    <NodePicker
                        label={isZh ? '起点 (From)' : 'Origin (From)'}
                        node={from?.node ?? null}
                        allNodes={allNodes}
                        onPick={(n) => { setFrom({ node: n, entityId: entityIdOf(n) }); setResult(null) }}
                        onClear={() => { setFrom(null); setResult(null) }}
                        locale={locale}
                    />
                    <div className="flex justify-center">
                        <button
                            type="button"
                            onClick={handleSwap}
                            disabled={!from && !to}
                            aria-label={isZh ? '交换' : 'Swap'}
                            title={isZh ? '交换起点和终点' : 'Swap origin and destination'}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                        >
                            <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <NodePicker
                        label={isZh ? '终点 (To)' : 'Destination (To)'}
                        node={to?.node ?? null}
                        allNodes={allNodes}
                        onPick={(n) => { setTo({ node: n, entityId: entityIdOf(n) }); setResult(null) }}
                        onClear={() => { setTo(null); setResult(null) }}
                        locale={locale}
                    />
                </div>

                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{isZh ? '最大深度' : 'Max depth'}</span>
                    <input
                        type="number"
                        min={1}
                        max={20}
                        value={maxDepth}
                        onChange={e => setMaxDepth(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                        className="h-7 w-14 rounded border border-border bg-background px-2 text-foreground focus:border-primary/60 focus:outline-none"
                    />
                </div>

                <div className="mt-3 flex gap-2">
                    <button
                        type="button"
                        onClick={handleFind}
                        disabled={!from || !to || loading}
                        className="flex-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
                    >
                        {loading
                            ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> {isZh ? '查找中…' : 'Finding…'}</span>
                            : (isZh ? '查找路径' : 'Find path')}
                    </button>
                    {(from || to || result) && (
                        <button
                            type="button"
                            onClick={handleClearAll}
                            className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            {isZh ? '清空' : 'Clear'}
                        </button>
                    )}
                </div>

                {error && (
                    <div className="mt-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1 break-words">{error}</span>
                    </div>
                )}

                {result && !loading && (
                    <section className="mt-4">
                        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            {result.found
                                ? (isZh ? `路径（${result.path.length} 步 · 深度 ${result.depth}）` : `Path (${result.path.length} steps · depth ${result.depth})`)
                                : (isZh ? '未找到路径' : 'No path found')}
                        </h3>
                        {result.found && result.path.length > 0 ? (
                            <div className="space-y-1">
                                {result.path.map((entity, i) => (
                                    <div key={`${entity.id}-${i}`} className="flex items-stretch">
                                        <div className="flex w-6 shrink-0 flex-col items-center">
                                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-[10px] font-mono text-primary">
                                                {i + 1}
                                            </span>
                                            {i < result.path.length - 1 && (
                                                <span className="flex-1 w-px bg-border" />
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => onJumpEntity(entity)}
                                            className="ml-1 mb-1 flex-1 rounded-md border border-border/40 bg-background/30 px-2 py-1.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                                            title={entity.qualified_name || entity.name}
                                        >
                                            <div className="truncate text-xs font-medium text-foreground">
                                                {entity.qualified_name || entity.name}
                                            </div>
                                            {(entity.kind || entity.file) && (
                                                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                                    {entity.kind && (
                                                        <span className="rounded bg-muted px-1 py-px uppercase tracking-wider">
                                                            {entity.kind}
                                                        </span>
                                                    )}
                                                    {entity.file && (
                                                        <span className="truncate font-mono">
                                                            {entity.file}{entity.start_line ? `:${entity.start_line}` : ''}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">
                                {isZh ? '在指定深度内无法从起点到达终点。可以尝试调大深度。' : 'No path within the given max depth. Try increasing it.'}
                            </p>
                        )}
                    </section>
                )}
            </div>
        </aside>
    )
}

// ── NodePicker 子组件：button 显示当前节点 / dropdown search ──
function NodePicker({
    label, node, allNodes, onPick, onClear, locale,
}: {
    label: string
    node: KGNode | null
    allNodes: KGNode[]
    onPick: (n: KGNode) => void
    onClear: () => void
    locale: string
}) {
    const isZh = locale === 'zh'
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const wrapRef = useRef<HTMLDivElement>(null)

    const results = useMemo(() => {
        const q = query.trim()
        if (q.length < 2) return []
        const out: { node: KGNode; score: number }[] = []
        for (const n of allNodes) {
            const s = scoreNode(n, q)
            if (s > 0) out.push({ node: n, score: s })
        }
        out.sort((a, b) => b.score - a.score)
        return out.slice(0, 8)
    }, [allNodes, query])

    useEffect(() => {
        if (!open) return
        const h = (e: MouseEvent) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
        }
        document.addEventListener('mousedown', h)
        return () => document.removeEventListener('mousedown', h)
    }, [open])

    return (
        <div ref={wrapRef} className="relative">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
            {node ? (
                <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/40 px-2 py-1.5">
                    <span className="flex-1 min-w-0 truncate text-xs text-foreground" title={node.displayLabel || node.label}>
                        {node.displayLabel || node.label}
                    </span>
                    <button
                        type="button"
                        onClick={onClear}
                        aria-label={isZh ? '清除' : 'Clear'}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <X className="h-3 w-3" />
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="flex w-full items-center gap-1.5 rounded-md border border-dashed border-border bg-background/30 px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                    <Search className="h-3 w-3" />
                    <span className="flex-1">{isZh ? '点击选择节点…' : 'Click to pick a node…'}</span>
                    <ChevronDown className="h-3 w-3" />
                </button>
            )}
            {open && !node && (
                <div className="absolute left-0 top-full z-50 mt-1 w-full rounded-md border border-border bg-card shadow-lg">
                    <input
                        type="text"
                        autoFocus
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        placeholder={isZh ? '搜索节点名…' : 'Search node name…'}
                        className="w-full border-b border-border/40 bg-transparent px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                    <div className="max-h-48 overflow-y-auto">
                        {query.trim().length < 2 ? (
                            <p className="px-2 py-2 text-[10px] text-muted-foreground">
                                {isZh ? '输入至少 2 个字符开始搜索' : 'Type at least 2 chars to search'}
                            </p>
                        ) : results.length === 0 ? (
                            <p className="px-2 py-2 text-[10px] text-muted-foreground">
                                {isZh ? '无匹配' : 'No match'}
                            </p>
                        ) : results.map((r) => (
                            <button
                                key={r.node.id}
                                type="button"
                                onClick={() => { onPick(r.node); setOpen(false); setQuery('') }}
                                className={cn(
                                    'flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs',
                                    'text-foreground/85 transition-colors hover:bg-primary/10 hover:text-foreground',
                                )}
                            >
                                <span className="flex-1 truncate" title={r.node.displayLabel || r.node.label}>
                                    {r.node.displayLabel || r.node.label}
                                </span>
                                <span className="shrink-0 text-[9px] uppercase tracking-wider text-muted-foreground">
                                    {r.node.type || 'node'}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
