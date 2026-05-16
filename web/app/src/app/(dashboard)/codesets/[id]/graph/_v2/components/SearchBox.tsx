'use client'

// V2 节点搜索框：在内存里对全图节点做 fuzzy match，下拉显示结果。
// 选中结果时由 onSelect 触发外部状态变化（展开 layer/container + 高亮 + 飞行）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { KGNode } from '../lib/types'

interface SearchBoxProps {
    nodes: KGNode[]
    onSelect: (node: KGNode) => void
    locale: string
    placeholder?: string
}

interface ScoredResult {
    node: KGNode
    score: number
}

/** 简单 fuzzy score：完全匹配 / 前缀匹配 / 包含匹配 各给不同权重。返回 0 = 不匹配。*/
function fuzzyScore(target: string, query: string): number {
    if (!query || !target) return 0
    const t = target.toLowerCase()
    const q = query.toLowerCase()
    if (t === q) return 100
    if (t.startsWith(q)) return 80
    const idx = t.indexOf(q)
    if (idx >= 0) {
        // 命中位置越靠前分越高
        return Math.max(60 - idx, 10)
    }
    return 0
}

function scoreNode(node: KGNode, query: string): number {
    const name = node.displayLabel || node.label
    const full = node.label
    const pkg = node.package || ''
    return Math.max(
        fuzzyScore(name, query),
        fuzzyScore(full, query) - 5,         // qualified name 略低一点
        fuzzyScore(pkg, query) - 10,         // package 名再低
    )
}

const TYPE_COLORS: Record<string, string> = {
    file: 'var(--color-node-file)',
    function: 'var(--color-node-function)',
    method: 'var(--color-node-function)',
    class: 'var(--color-node-class)',
    struct: 'var(--color-node-class)',
    interface: 'var(--color-node-service)',
    package: 'var(--color-node-module)',
    module: 'var(--color-node-module)',
}
function typeColor(t?: string) {
    if (!t) return 'var(--color-text-muted)'
    return TYPE_COLORS[t.toLowerCase()] ?? 'var(--color-text-muted)'
}

const MAX_RESULTS = 10

export function SearchBox({ nodes, onSelect, locale, placeholder }: SearchBoxProps) {
    const [query, setQuery] = useState('')
    const [open, setOpen] = useState(false)
    const [activeIdx, setActiveIdx] = useState(0)
    const inputRef = useRef<HTMLInputElement>(null)
    const wrapRef = useRef<HTMLDivElement>(null)

    const isZh = locale === 'zh'
    const ph = placeholder ?? (isZh ? '按节点名搜索…' : 'Search by node name…')

    const results = useMemo<ScoredResult[]>(() => {
        const q = query.trim()
        if (q.length < 2) return []
        const out: ScoredResult[] = []
        for (const node of nodes) {
            const s = scoreNode(node, q)
            if (s > 0) out.push({ node, score: s })
        }
        out.sort((a, b) => b.score - a.score)
        return out.slice(0, MAX_RESULTS)
    }, [nodes, query])

    // 点击外部关闭下拉
    useEffect(() => {
        if (!open) return
        const handler = (e: MouseEvent) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [open])

    const handleSelect = useCallback((node: KGNode) => {
        onSelect(node)
        setQuery('')
        setOpen(false)
        inputRef.current?.blur()
    }, [onSelect])

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (!open || results.length === 0) return
        if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActiveIdx(i => Math.min(i + 1, results.length - 1))
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActiveIdx(i => Math.max(i - 1, 0))
        } else if (e.key === 'Enter') {
            e.preventDefault()
            const r = results[activeIdx]
            if (r) handleSelect(r.node)
        } else if (e.key === 'Escape') {
            setOpen(false)
            inputRef.current?.blur()
        }
    }, [open, results, activeIdx, handleSelect])

    const clear = () => {
        setQuery('')
        setOpen(false)
        inputRef.current?.focus()
    }

    return (
        <div ref={wrapRef} className="relative w-72">
            <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setOpen(true); setActiveIdx(0) }}
                    onFocus={() => { if (query.trim().length >= 2) setOpen(true) }}
                    onKeyDown={handleKeyDown}
                    placeholder={ph}
                    data-testid="v2-search-input"
                    className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
                {query && (
                    <button
                        type="button"
                        onClick={clear}
                        aria-label={isZh ? '清除' : 'Clear'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <X className="h-3 w-3" />
                    </button>
                )}
            </div>

            {open && query.trim().length >= 2 && (
                <div className="absolute left-0 top-full z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-card shadow-lg">
                    {results.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-muted-foreground">
                            {isZh ? '无匹配节点' : 'No matching nodes'}
                        </div>
                    ) : (
                        results.map((r, i) => {
                            const active = i === activeIdx
                            const color = typeColor(r.node.type)
                            return (
                                <button
                                    key={r.node.id}
                                    type="button"
                                    onMouseEnter={() => setActiveIdx(i)}
                                    onClick={() => handleSelect(r.node)}
                                    className={cn(
                                        'flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors',
                                        active ? 'bg-primary/10 text-foreground' : 'text-foreground/85 hover:bg-muted/60',
                                    )}
                                >
                                    <span
                                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                                        style={{ background: color }}
                                        aria-hidden
                                    />
                                    <span className="flex-1 truncate font-medium" title={r.node.displayLabel || r.node.label}>
                                        {r.node.displayLabel || r.node.label}
                                    </span>
                                    <span className="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">
                                        {r.node.type || 'node'}
                                    </span>
                                </button>
                            )
                        })
                    )}
                </div>
            )}
        </div>
    )
}
