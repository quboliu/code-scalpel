'use client'

import { Boxes, GitBranch, Layers, Sparkles } from 'lucide-react'
import { type GraphStats } from '../../_lib/types'

interface ProjectOverviewProps {
    projectName: string
    stats: GraphStats
    packages: string[]
    onSelectPackage?: (pkg: string) => void
    locale: string
}

/**
 * 空闲态 Info Tab 的默认内容：展示项目级别的"鸟瞰"信息。
 * 替代 GraphStatsSidebar 的概览块（drilldown 由 NodeInfo 接管）。
 */
export function ProjectOverview({
    projectName,
    stats,
    packages,
    onSelectPackage,
    locale,
}: ProjectOverviewProps) {
    const isZh = locale === 'zh'
    const visiblePct = stats.totalNodes > 0
        ? Math.round((stats.visibleNodes / stats.totalNodes) * 100)
        : 0

    return (
        <div className="flex flex-col gap-4 p-4">
            <header className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {isZh ? '项目概览' : 'Project'}
                </p>
                <h2 className="font-serif text-2xl leading-tight text-foreground break-all">{projectName}</h2>
                <p className="text-xs text-muted-foreground">
                    {isZh ? '选中任一节点以查看其详情；切到 Files 浏览源文件树。' : 'Select any node to see details; switch to Files to browse the source tree.'}
                </p>
            </header>

            <section className="grid grid-cols-2 gap-2">
                <StatCard
                    icon={<Boxes className="h-3.5 w-3.5" />}
                    label={isZh ? '节点总数' : 'Nodes'}
                    value={stats.totalNodes}
                    sub={isZh ? `${stats.visibleNodes} 个可见 · ${visiblePct}%` : `${stats.visibleNodes} visible · ${visiblePct}%`}
                />
                <StatCard
                    icon={<GitBranch className="h-3.5 w-3.5" />}
                    label={isZh ? '边总数' : 'Edges'}
                    value={stats.totalEdges}
                    sub={isZh ? `${stats.visibleEdges} 个可见` : `${stats.visibleEdges} visible`}
                />
                <StatCard
                    icon={<Layers className="h-3.5 w-3.5" />}
                    label={isZh ? '包数量' : 'Packages'}
                    value={packages.length}
                    sub={isZh ? '点击下方包名以过滤' : 'Click below to filter'}
                />
                <StatCard
                    icon={<Sparkles className="h-3.5 w-3.5" />}
                    label={isZh ? '平均度' : 'Avg degree'}
                    value={stats.avgDegree.toFixed(1)}
                    sub={isZh ? `密度 ${(stats.density * 100).toFixed(2)}%` : `Density ${(stats.density * 100).toFixed(2)}%`}
                />
            </section>

            <section>
                <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {isZh ? '节点类型分布' : 'Node Types'}
                </h3>
                <div className="space-y-1">
                    {stats.nodeTypeDist.slice(0, 8).map((item) => {
                        const pct = stats.totalNodes > 0 ? Math.round((item.count / stats.totalNodes) * 100) : 0
                        return (
                            <div key={item.type} className="flex items-center gap-2 text-xs">
                                <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ background: item.color }}
                                    aria-hidden
                                />
                                <span className="flex-1 truncate text-foreground">{item.type}</span>
                                <span className="text-muted-foreground font-mono tabular-nums">{item.count}</span>
                                <span className="w-10 text-right text-muted-foreground/70 font-mono tabular-nums">{pct}%</span>
                            </div>
                        )
                    })}
                </div>
            </section>

            {packages.length > 0 && (
                <section>
                    <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                        {isZh ? '包（点击过滤）' : 'Packages (click to filter)'}
                    </h3>
                    <div className="flex flex-wrap gap-1">
                        {packages.slice(0, 20).map((pkg) => (
                            <button
                                key={pkg}
                                type="button"
                                onClick={() => onSelectPackage?.(pkg)}
                                className="rounded-md border border-border/40 bg-background/40 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                            >
                                {pkg}
                            </button>
                        ))}
                    </div>
                </section>
            )}
        </div>
    )
}

function StatCard({
    icon,
    label,
    value,
    sub,
}: {
    icon: React.ReactNode
    label: string
    value: number | string
    sub: string
}) {
    return (
        <div className="rounded-lg border border-border/40 bg-background/40 px-3 py-2">
            <div className="flex items-center gap-1 text-muted-foreground">
                {icon}
                <span className="text-[10px] uppercase tracking-wider">{label}</span>
            </div>
            <div className="mt-1 font-serif text-2xl text-foreground leading-none">{value}</div>
            <div className="mt-1 text-[10px] text-muted-foreground/70">{sub}</div>
        </div>
    )
}
