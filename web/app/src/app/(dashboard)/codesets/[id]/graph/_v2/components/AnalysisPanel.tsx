'use client'

// V2 6 种 Analysis 统一渲染浮层。
// 数据通过 analysisAdapter 归一化为 AnalysisDisplayResult，本组件不区分 kind。
import { X, Loader2, AlertTriangle, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AnalysisDisplayResult, DisplayItem } from '../lib/analysisAdapter'

interface AnalysisPanelProps {
    result: AnalysisDisplayResult | null
    loading: boolean
    error: string | null
    /** 点击 item 跳转：传 id 或 qualified_name，page 用这两个去 allNodes 反查 KGNode */
    onJumpItem: (idOrQname: { id?: string; qualifiedName?: string; name: string }) => void
    onClose: () => void
    locale: string
}

export function AnalysisPanel({ result, loading, error, onJumpItem, onClose, locale }: AnalysisPanelProps) {
    const isZh = locale === 'zh'

    return (
        <aside className="flex h-full min-h-0 w-[360px] shrink-0 flex-col border-l border-border/40 bg-card">
            <header className="flex shrink-0 items-center justify-between border-b border-border/40 px-4 py-2">
                <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                        {isZh ? '分析' : 'Analysis'}
                    </p>
                    <h2 className="mt-0.5 truncate font-serif text-base leading-tight text-foreground" title={result?.title}>
                        {result?.title || (loading ? (isZh ? '加载中…' : 'Loading…') : (isZh ? '分析结果' : 'Analysis result'))}
                    </h2>
                    {result?.subtitle && (
                        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{result.subtitle}</p>
                    )}
                </div>
                <button
                    type="button"
                    aria-label={isZh ? '关闭' : 'Close'}
                    onClick={onClose}
                    className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {loading && (
                    <div className="flex h-32 items-center justify-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-xs">{isZh ? '分析中…' : 'Analyzing…'}</span>
                    </div>
                )}
                {error && (
                    <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1 break-words">{error}</span>
                    </div>
                )}
                {!loading && !error && result?.isEmpty && (
                    <div className="px-3 py-8 text-center">
                        <p className="text-xs text-muted-foreground">
                            {isZh ? '没有相关结果。' : 'No related results.'}
                        </p>
                    </div>
                )}
                {!loading && !error && result && !result.isEmpty && result.sections.map((section, sidx) => (
                    <section key={sidx} className="mb-3">
                        <h3 className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            {section.label} <span className="font-mono text-muted-foreground/70">· {section.items.length}</span>
                        </h3>
                        <div className="space-y-1">
                            {section.items.slice(0, 100).map((item, iidx) => (
                                <AnalysisRow key={`${sidx}-${iidx}`} item={item} onClick={() => onJumpItem(item)} />
                            ))}
                            {section.items.length > 100 && (
                                <p className="px-2 text-[10px] text-muted-foreground/70">
                                    … +{section.items.length - 100} {isZh ? '更多' : 'more'}
                                </p>
                            )}
                        </div>
                    </section>
                ))}
            </div>
        </aside>
    )
}

function AnalysisRow({ item, onClick }: { item: DisplayItem; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'group flex w-full items-start gap-2 rounded-md border border-border/30 bg-background/30 px-2 py-1.5 text-left',
                'transition-colors hover:border-primary/40 hover:bg-primary/5',
            )}
            title={item.qualifiedName || item.name}
        >
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-foreground">{item.name}</span>
                    {item.kind && (
                        <span className="shrink-0 rounded bg-muted px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                            {item.kind}
                        </span>
                    )}
                </div>
                {(item.file || item.extra) && (
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] text-muted-foreground">
                        {item.file && (
                            <span className="truncate font-mono">
                                {item.file}{item.line ? `:${item.line}` : ''}
                            </span>
                        )}
                        {item.extra && (
                            <span className="shrink-0 rounded bg-muted/60 px-1 text-[9px]">{item.extra}</span>
                        )}
                    </div>
                )}
            </div>
            <ExternalLink className="mt-1 h-3 w-3 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary" />
        </button>
    )
}
