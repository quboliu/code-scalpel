'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Sparkles, Loader2, RefreshCw } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api } from '@/lib/api'
import type { KGNode, KGEdge } from '../_lib/types'

type GraphExplainPanelProps = {
    projectId: string
    visibleNodes: KGNode[]
    visibleEdges: KGEdge[]
    onClose: () => void
    locale: string
}

export function GraphExplainPanel({ projectId, visibleNodes, visibleEdges, onClose, locale }: GraphExplainPanelProps) {
    const zh = locale === 'zh'
    const [content, setContent] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    // 当前在跑的请求的 AbortController：新请求 / 卸载时真正掐断底层 fetch。
    const abortCtrlRef = useRef<AbortController | null>(null)
    const contentRef = useRef<HTMLDivElement>(null)

    const runExplain = useCallback(async () => {
        if (visibleNodes.length === 0) return

        // 掉旧请求：StrictMode 双挂载 / 用户连点"重新生成"时，先 abort 上一个，
        // 杜绝并发悬挂的 SSE 连接（"unexpected EOF" 的根因）。
        abortCtrlRef.current?.abort()
        const ctrl = new AbortController()
        abortCtrlRef.current = ctrl

        setLoading(true)
        setError(null)
        setContent('')

        const req = {
            nodes: visibleNodes.map(n => ({
                id: n.id,
                name: n.displayLabel || n.label,
                type: n.type || 'Entity',
                package: n.package,
            })),
            edges: visibleEdges.map(e => ({
                source: e.source,
                target: e.target,
                type: e.label,
            })),
            locale,
        }

        try {
            let acc = ''
            for await (const { event, data } of api.graph.explainStream(projectId, req, ctrl.signal)) {
                if (ctrl.signal.aborted) break
                const d = data as any
                switch (event) {
                    case 'delta':
                        if (d?.content) {
                            acc += d.content
                            setContent(acc)
                        }
                        break
                    case 'error':
                        setError(d?.error || (zh ? '分析失败' : 'Analysis failed'))
                        break
                    case 'done':
                        break
                }
            }
        } catch (err) {
            // abort 触发的 AbortError 不是真错误，不展示给用户
            const aborted = ctrl.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')
            if (!aborted) {
                setError(err instanceof Error ? err.message : String(err))
            }
        } finally {
            // 只有"自己"还是当前请求时才结束 loading（避免被后发请求的 finally 误清）
            if (abortCtrlRef.current === ctrl) setLoading(false)
        }
    }, [projectId, visibleNodes, visibleEdges, locale, zh])

    useEffect(() => {
        runExplain()
        return () => { abortCtrlRef.current?.abort() }
    }, []) // Only run on mount

    // Auto-scroll to bottom as content streams
    useEffect(() => {
        if (contentRef.current) {
            contentRef.current.scrollTop = contentRef.current.scrollHeight
        }
    }, [content])

    return (
        // h-full + min-h-0：flex item 的 min-height 默认是 auto，会被内容撑大反过来超出父容器，
        // 导致里头的 overflow-auto 永远不触发滚动条。这两个一起加是 flex + 滚动容器的标准修复。
        <aside className="flex h-full min-h-0 w-[380px] shrink-0 flex-col border-l bg-card">
            <header className="flex items-center justify-between border-b px-4 py-2">
                <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    <span className="text-sm font-medium">{zh ? '图谱解说' : 'Graph Explanation'}</span>
                </div>
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={runExplain}
                        disabled={loading}
                        title={zh ? '重新生成' : 'Regenerate'}
                        className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-50"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                    <button type="button" onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-muted">
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </header>

            <div className="flex items-center gap-2 border-b px-4 py-1.5 text-[11px] text-muted-foreground">
                <span>{visibleNodes.length} {zh ? '节点' : 'nodes'}</span>
                <span>{visibleEdges.length} {zh ? '边' : 'edges'}</span>
                {loading && <Loader2 className="h-3 w-3 animate-spin" />}
            </div>

            <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                {error && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-3 py-2 mb-3">
                        <p className="text-xs text-amber-600 dark:text-amber-500">{error}</p>
                    </div>
                )}

                {content ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none text-sm leading-relaxed">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                    </div>
                ) : !loading && !error ? (
                    <p className="text-sm text-muted-foreground">{zh ? '暂无内容' : 'No content'}</p>
                ) : null}

                {loading && !content && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {zh ? '正在分析图谱结构...' : 'Analyzing graph structure...'}
                    </div>
                )}
            </div>
        </aside>
    )
}
