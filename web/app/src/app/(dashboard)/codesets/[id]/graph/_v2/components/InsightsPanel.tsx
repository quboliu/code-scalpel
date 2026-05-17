'use client'

// V2 Insights 面板：右抽屉，汇总项目级图谱统计 + 热点排行。
// 跟 _legacy/components/GraphStatsSidebar.tsx 互不相干，是 V2 自己的实现。
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
    X, BarChart3, Loader2, Flame, Package, FileCode, Zap, ArrowLeftRight, RotateCw, ExternalLink, ChevronDown, ChevronRight,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { GraphInsights, GraphHotspotItem, GraphCallPairItem, GraphCycleItem } from '@/lib/api'

interface InsightsPanelProps {
    projectId: string
    /** 跳转到某个 name/qname 对应的节点 —— 复用 V2 现成的 search-select 逻辑 */
    onJumpByName: (name: string, qname?: string) => void
    onClose: () => void
    locale: string
}

type SectionKey =
    | 'summary'
    | 'hot_libraries'
    | 'hot_packages'
    | 'hot_files'
    | 'hot_functions'
    | 'entry_functions'
    | 'cross_package_calls'
    | 'cyclic_packages'

export function InsightsPanel({ projectId, onJumpByName, onClose, locale }: InsightsPanelProps) {
    const isZh = locale === 'zh'
    const [openSection, setOpenSection] = useState<SectionKey>('summary')

    const { data, isLoading, error } = useQuery<GraphInsights>({
        queryKey: ['graph-insights-v2', projectId],
        queryFn: () => api.graph.insights(projectId),
        staleTime: 60_000,
    })

    const toggle = (k: SectionKey) => setOpenSection(prev => prev === k ? 'summary' : k)

    return (
        <aside className="flex h-full min-h-0 w-[360px] shrink-0 flex-col border-l border-border/40 bg-card">
            <header className="flex shrink-0 items-center justify-between border-b border-border/40 px-4 py-2">
                <div className="flex items-center gap-2">
                    <BarChart3 className="h-3.5 w-3.5 text-primary" />
                    <span className="text-sm font-medium text-foreground">
                        {isZh ? '图谱洞察' : 'Graph Insights'}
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

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {isLoading && (
                    <div className="flex h-32 items-center justify-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-xs">{isZh ? '加载中…' : 'Loading…'}</span>
                    </div>
                )}
                {error && (
                    <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                        {(error as Error).message || (isZh ? '加载失败' : 'Failed to load insights')}
                    </div>
                )}
                {data && (
                    <>
                        {/* Summary —— 一定常驻，不可折叠 */}
                        <SummaryGrid summary={data.summary} isZh={isZh} />

                        <HotspotSection
                            keyName="hot_libraries"
                            icon={Flame}
                            title={isZh ? '热点库' : 'Hot Libraries'}
                            items={data.hot_libraries}
                            isOpen={openSection === 'hot_libraries'}
                            onToggle={() => toggle('hot_libraries')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                        <HotspotSection
                            keyName="hot_packages"
                            icon={Package}
                            title={isZh ? '热点包' : 'Hot Packages'}
                            items={data.hot_packages}
                            isOpen={openSection === 'hot_packages'}
                            onToggle={() => toggle('hot_packages')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                        <HotspotSection
                            keyName="hot_files"
                            icon={FileCode}
                            title={isZh ? '热点文件' : 'Hot Files'}
                            items={data.hot_files}
                            isOpen={openSection === 'hot_files'}
                            onToggle={() => toggle('hot_files')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                        <HotspotSection
                            keyName="hot_functions"
                            icon={Flame}
                            title={isZh ? '热点函数' : 'Hot Functions'}
                            items={data.hot_functions}
                            isOpen={openSection === 'hot_functions'}
                            onToggle={() => toggle('hot_functions')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                        <HotspotSection
                            keyName="entry_functions"
                            icon={Zap}
                            title={isZh ? '入口函数' : 'Entry Functions'}
                            items={data.entry_functions}
                            isOpen={openSection === 'entry_functions'}
                            onToggle={() => toggle('entry_functions')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                        <CallPairSection
                            icon={ArrowLeftRight}
                            title={isZh ? '跨包调用' : 'Cross-package Calls'}
                            items={data.cross_package_calls}
                            isOpen={openSection === 'cross_package_calls'}
                            onToggle={() => toggle('cross_package_calls')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                        <CycleSection
                            icon={RotateCw}
                            title={isZh ? '循环依赖' : 'Cyclic Packages'}
                            items={data.cyclic_packages}
                            isOpen={openSection === 'cyclic_packages'}
                            onToggle={() => toggle('cyclic_packages')}
                            onJump={onJumpByName}
                            isZh={isZh}
                        />
                    </>
                )}
            </div>
        </aside>
    )
}

// ── Summary 网格 ─────────────────────────────────────
function SummaryGrid({ summary, isZh }: { summary: GraphInsights['summary']; isZh: boolean }) {
    const cells = useMemo(() => ([
        { label: isZh ? '包' : 'Packages', value: summary.packages },
        { label: isZh ? '函数' : 'Functions', value: summary.functions },
        { label: isZh ? '方法' : 'Methods', value: summary.methods },
        { label: isZh ? '调用' : 'Calls', value: summary.calls },
        { label: isZh ? '引用' : 'Refs', value: summary.references },
        { label: isZh ? '读取' : 'Reads', value: summary.reads ?? 0 },
        { label: isZh ? '写入' : 'Writes', value: summary.writes ?? 0 },
    ]), [summary, isZh])

    return (
        <div className="mb-2 rounded-md border border-border/30 bg-background/30 p-2">
            <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <BarChart3 className="h-3 w-3" />
                <span>{isZh ? '概览' : 'Summary'}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
                {cells.map(c => (
                    <div
                        key={c.label}
                        className="rounded bg-muted/40 px-1.5 py-1 text-center"
                        title={`${c.label}: ${c.value}`}
                    >
                        <div className="font-mono text-sm font-medium text-foreground">{formatNum(c.value)}</div>
                        <div className="text-[9px] text-muted-foreground">{c.label}</div>
                    </div>
                ))}
            </div>
        </div>
    )
}

// ── 可折叠区域外壳 ────────────────────────────────────
function SectionHeader({
    icon: Icon, title, count, isOpen, onToggle,
}: {
    icon: typeof Flame
    title: string
    count: number
    isOpen: boolean
    onToggle: () => void
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className="flex w-full items-center justify-between rounded-t-md border border-border/30 bg-background/30 px-2 py-1.5 transition-colors hover:bg-primary/5"
        >
            <div className="flex items-center gap-1.5">
                {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                <Icon className="h-3 w-3 text-primary" />
                <span className="text-xs font-medium text-foreground">{title}</span>
            </div>
            <span className="rounded-full bg-muted px-1.5 text-[10px] font-mono text-muted-foreground">
                {count}
            </span>
        </button>
    )
}

// ── Hotspot 列表（库/包/文件/函数/入口函数 通用） ─────
function HotspotSection({
    keyName, icon, title, items, isOpen, onToggle, onJump, isZh,
}: {
    keyName: SectionKey
    icon: typeof Flame
    title: string
    items: GraphHotspotItem[] | null | undefined
    isOpen: boolean
    onToggle: () => void
    onJump: (name: string, qname?: string) => void
    isZh: boolean
}) {
    const safe = items ?? []
    return (
        <div className="mb-1.5">
            <SectionHeader icon={icon} title={title} count={safe.length} isOpen={isOpen} onToggle={onToggle} />
            {isOpen && (
                <div className="rounded-b-md border border-t-0 border-border/30 bg-background/10 p-1">
                    {safe.length === 0 && (
                        <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                            {isZh ? '暂无数据' : 'No items'}
                        </div>
                    )}
                    {safe.slice(0, 20).map((it, idx) => (
                        <button
                            key={(it.qualified_name || it.name) + idx}
                            type="button"
                            onClick={() => onJump(it.name, it.qualified_name)}
                            className="group mb-0.5 flex w-full items-start gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-primary/10"
                            title={isZh ? `跳转到 ${it.qualified_name || it.name}` : `Jump to ${it.qualified_name || it.name}`}
                        >
                            <span className="mt-px shrink-0 w-5 font-mono text-[10px] text-muted-foreground">#{idx + 1}</span>
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-medium text-foreground">{it.name}</div>
                                <div className="truncate font-mono text-[10px] text-muted-foreground">
                                    {it.qualified_name || it.file || it.node_type || ''}
                                </div>
                                <div className="mt-0.5 flex flex-wrap gap-1 text-[9px] text-muted-foreground">
                                    <Metric label={isZh ? '调入' : 'in'} v={it.incoming_calls} />
                                    <Metric label={isZh ? '调出' : 'out'} v={it.outgoing_calls} />
                                    <Metric label={isZh ? '引用' : 'refs'} v={it.references} />
                                    <Metric label={isZh ? '分' : 'score'} v={it.score} highlight />
                                </div>
                            </div>
                            <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

// ── 跨包调用对 ───────────────────────────────────────
function CallPairSection({
    icon, title, items, isOpen, onToggle, onJump, isZh,
}: {
    icon: typeof ArrowLeftRight
    title: string
    items: GraphCallPairItem[] | null | undefined
    isOpen: boolean
    onToggle: () => void
    onJump: (name: string, qname?: string) => void
    isZh: boolean
}) {
    const safe = items ?? []
    return (
        <div className="mb-1.5">
            <SectionHeader icon={icon} title={title} count={safe.length} isOpen={isOpen} onToggle={onToggle} />
            {isOpen && (
                <div className="rounded-b-md border border-t-0 border-border/30 bg-background/10 p-1">
                    {safe.length === 0 && (
                        <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                            {isZh ? '暂无数据' : 'No items'}
                        </div>
                    )}
                    {safe.slice(0, 15).map((it, idx) => (
                        <div
                            key={`${it.source}->${it.target}-${idx}`}
                            className="mb-0.5 rounded border border-border/20 bg-background/30 p-1.5"
                        >
                            <div className="flex items-center gap-1 truncate text-[11px]">
                                <button
                                    type="button"
                                    onClick={() => onJump(it.source)}
                                    className="truncate text-foreground hover:text-primary"
                                    title={it.source}
                                >
                                    {it.source}
                                </button>
                                <ArrowLeftRight className="h-2.5 w-2.5 shrink-0 text-muted-foreground" />
                                <button
                                    type="button"
                                    onClick={() => onJump(it.target)}
                                    className="truncate text-foreground hover:text-primary"
                                    title={it.target}
                                >
                                    {it.target}
                                </button>
                            </div>
                            <div className="mt-0.5 flex gap-2 text-[9px] text-muted-foreground">
                                <Metric label={isZh ? '调用' : 'calls'} v={it.calls} />
                                <Metric label={isZh ? '分' : 'score'} v={it.score} highlight />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ── 循环依赖 ─────────────────────────────────────────
function CycleSection({
    icon, title, items, isOpen, onToggle, onJump, isZh,
}: {
    icon: typeof RotateCw
    title: string
    items: GraphCycleItem[] | null | undefined
    isOpen: boolean
    onToggle: () => void
    onJump: (name: string, qname?: string) => void
    isZh: boolean
}) {
    const safe = items ?? []
    return (
        <div className="mb-1.5">
            <SectionHeader icon={icon} title={title} count={safe.length} isOpen={isOpen} onToggle={onToggle} />
            {isOpen && (
                <div className="rounded-b-md border border-t-0 border-border/30 bg-background/10 p-1">
                    {safe.length === 0 && (
                        <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                            {isZh ? '未发现循环依赖' : 'No cycles detected'}
                        </div>
                    )}
                    {safe.slice(0, 15).map((it, idx) => (
                        <div
                            key={`${it.left}<->${it.right}-${idx}`}
                            className="mb-0.5 rounded border border-amber-500/30 bg-amber-500/5 p-1.5"
                        >
                            <div className="flex items-center gap-1 truncate text-[11px]">
                                <button
                                    type="button"
                                    onClick={() => onJump(it.left)}
                                    className="truncate text-foreground hover:text-primary"
                                    title={it.left}
                                >
                                    {it.left}
                                </button>
                                <RotateCw className="h-2.5 w-2.5 shrink-0 text-amber-500" />
                                <button
                                    type="button"
                                    onClick={() => onJump(it.right)}
                                    className="truncate text-foreground hover:text-primary"
                                    title={it.right}
                                >
                                    {it.right}
                                </button>
                            </div>
                            <div className="mt-0.5 flex gap-2 text-[9px] text-muted-foreground">
                                <Metric label={isZh ? '左→右' : 'l→r'} v={it.calls_left} />
                                <Metric label={isZh ? '右→左' : 'r→l'} v={it.calls_right} />
                                <Metric label={isZh ? '分' : 'score'} v={it.score} highlight />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

function Metric({ label, v, highlight }: { label: string; v: number; highlight?: boolean }) {
    return (
        <span className={highlight ? 'rounded bg-primary/10 px-1 text-primary' : ''}>
            {label} <span className="font-mono">{formatNum(v)}</span>
        </span>
    )
}

function formatNum(n: number): string {
    if (n == null) return '0'
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
    if (Number.isInteger(n)) return String(n)
    return n.toFixed(2)
}
