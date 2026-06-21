'use client'

import { useState, type ReactNode } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    Activity,
    AlertTriangle,
    ArrowDownLeft,
    ArrowUpRight,
    BarChart3,
    ChevronRight,
    FileCode,
    GitBranch,
    GitPullRequest,
    Layers,
    Package,
    Search,
    Shield,
    Skull,
    Zap,
} from 'lucide-react'
import { api } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type Panel = 'overview' | 'deps' | 'callers' | 'quality' | 'concurrency' | 'snapshots'

export default function AnalysisPage() {
    const { locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string
    const [activePanel, setActivePanel] = useState<Panel>('overview')
    const zh = locale === 'zh'

    const panels: { key: Panel; icon: ReactNode; label: string; description: string }[] = [
        { key: 'overview', icon: <Layers className="h-4 w-4" />, label: zh ? '总览' : 'Overview', description: zh ? '规模、热点、耦合' : 'Scale, hotspots, coupling' },
        { key: 'deps', icon: <GitBranch className="h-4 w-4" />, label: zh ? '依赖分析' : 'Dependencies', description: zh ? '导入关系与循环依赖' : 'Imports and cycles' },
        { key: 'callers', icon: <GitPullRequest className="h-4 w-4" />, label: zh ? '调用链' : 'Call Chain', description: zh ? '上游和下游函数' : 'Callers and callees' },
        { key: 'quality', icon: <Shield className="h-4 w-4" />, label: zh ? '质量分析' : 'Quality', description: zh ? '复杂度、死代码、冲突' : 'Complexity, dead code, conflicts' },
        { key: 'concurrency', icon: <Activity className="h-4 w-4" />, label: zh ? '并发分析' : 'Concurrency', description: zh ? 'goroutine 启动点' : 'Goroutine launch points' },
        { key: 'snapshots', icon: <BarChart3 className="h-4 w-4" />, label: zh ? '版本快照' : 'Snapshots', description: zh ? '图谱版本和变更' : 'Graph versions and deltas' },
    ]

    return (
        <div className="space-y-5">
            <PageHeader
                title={zh ? '代码分析' : 'Code Analysis'}
                description={zh ? '从图谱索引中查看依赖、调用链、质量、并发和版本快照。' : 'Inspect dependencies, call chains, quality, concurrency, and snapshots from the graph index.'}
            />

            <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:h-[calc(100vh-15rem)] lg:min-h-[560px]">
                <aside className="space-y-1 rounded-xl border border-black/[0.07] bg-white p-2 shadow-sm">
                    {panels.map((p) => (
                        <button
                            key={p.key}
                            type="button"
                            onClick={() => setActivePanel(p.key)}
                            className={cn(
                                'flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left transition-colors',
                                activePanel === p.key
                                    ? 'bg-black text-white shadow-sm'
                                    : 'text-neutral-500 hover:bg-neutral-50 hover:text-neutral-950'
                            )}
                        >
                            <span className={cn('mt-0.5 shrink-0', activePanel === p.key ? 'text-white' : 'text-neutral-400')}>
                                {p.icon}
                            </span>
                            <span className="min-w-0">
                                <span className="block truncate text-sm font-medium">{p.label}</span>
                                <span className={cn('mt-0.5 block truncate text-[11px]', activePanel === p.key ? 'text-white/65' : 'text-neutral-400')}>
                                    {p.description}
                                </span>
                            </span>
                        </button>
                    ))}
                </aside>

                <section className="min-h-0 overflow-auto">
                    {activePanel === 'overview' && <OverviewPanel codesetId={codesetId} zh={zh} />}
                    {activePanel === 'deps' && <DepsPanel codesetId={codesetId} zh={zh} />}
                    {activePanel === 'callers' && <CallersPanel codesetId={codesetId} zh={zh} />}
                    {activePanel === 'quality' && <QualityPanel codesetId={codesetId} zh={zh} />}
                    {activePanel === 'concurrency' && <ConcurrencyPanel codesetId={codesetId} zh={zh} />}
                    {activePanel === 'snapshots' && <SnapshotsPanel codesetId={codesetId} zh={zh} />}
                </section>
            </div>
        </div>
    )
}

function OverviewPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const { data: packages, isLoading: pkgLoading } = useQuery({
        queryKey: ['analysis-packages', codesetId],
        queryFn: () => api.graph.analysis.packages(codesetId),
    })
    const { data: hotspots } = useQuery({
        queryKey: ['analysis-hotspots', codesetId],
        queryFn: () => api.graph.analysis.callHotspots(codesetId, 10),
    })
    const { data: coupling } = useQuery({
        queryKey: ['analysis-coupling', codesetId],
        queryFn: () => api.graph.analysis.coupling(codesetId),
    })

    const totalTypes = packages?.reduce((s, p) => s + p.type_count, 0) ?? 0
    const totalFuncs = packages?.reduce((s, p) => s + p.function_count, 0) ?? 0
    const totalFiles = packages?.reduce((s, p) => s + p.file_count, 0) ?? 0

    return (
        <PanelShell
            title={zh ? '项目总览' : 'Project Overview'}
            description={zh ? '包、文件、类型、函数规模，以及调用热点和包耦合度。' : 'Package, file, type, and function scale, plus call hotspots and package coupling.'}
        >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard icon={<Package className="h-4 w-4" />} label={zh ? '包' : 'Packages'} value={packages?.length ?? 0} loading={pkgLoading} />
                <StatCard icon={<FileCode className="h-4 w-4" />} label={zh ? '文件' : 'Files'} value={totalFiles} loading={pkgLoading} />
                <StatCard icon={<Layers className="h-4 w-4" />} label={zh ? '类型' : 'Types'} value={totalTypes} loading={pkgLoading} />
                <StatCard icon={<Zap className="h-4 w-4" />} label={zh ? '函数' : 'Functions'} value={totalFuncs} loading={pkgLoading} />
            </div>

            <div className="grid gap-3 xl:grid-cols-2">
                <SectionCard title={zh ? '调用热点 Top 10' : 'Call Hotspots Top 10'} icon={<Zap className="h-4 w-4 text-rose-500" />}>
                    <DenseList
                        items={hotspots?.map((h, i) => ({
                            key: h.id,
                            left: h.name,
                            right: `${h.count.toLocaleString()} ${zh ? '次调用' : 'calls'}`,
                            index: i + 1,
                        }))}
                        loadingLabel={zh ? '加载中...' : 'Loading...'}
                        emptyLabel={zh ? '暂无调用热点' : 'No call hotspots'}
                    />
                </SectionCard>
                <SectionCard title={zh ? '包耦合度 Top 10' : 'Package Coupling Top 10'} icon={<GitBranch className="h-4 w-4 text-violet-500" />}>
                    <DenseList
                        items={coupling?.slice(0, 10).map((c) => ({
                            key: c.package_path,
                            left: c.package_path.split('/').pop() || c.package_path,
                            right: `Ca=${c.afferent_coupling} Ce=${c.efferent_coupling} I=${c.instability.toFixed(2)}`,
                        }))}
                        loadingLabel={zh ? '加载中...' : 'Loading...'}
                        emptyLabel={zh ? '暂无耦合数据' : 'No coupling data'}
                    />
                </SectionCard>
            </div>
        </PanelShell>
    )
}

function DepsPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const [selectedPkg, setSelectedPkg] = useState('')
    const { data: packages } = useQuery({
        queryKey: ['analysis-packages', codesetId],
        queryFn: () => api.graph.analysis.packages(codesetId),
    })
    const { data: imports, isLoading: importsLoading } = useQuery({
        queryKey: ['analysis-imports', codesetId, selectedPkg],
        queryFn: () => api.graph.analysis.imports(codesetId, selectedPkg),
        enabled: !!selectedPkg,
    })
    const { data: circular } = useQuery({
        queryKey: ['analysis-circular', codesetId],
        queryFn: () => api.graph.analysis.circularDeps(codesetId),
    })

    return (
        <PanelShell
            title={zh ? '依赖分析' : 'Dependency Analysis'}
            description={zh ? '检查包导入关系、反向依赖和循环依赖。' : 'Inspect package imports, reverse dependencies, and circular dependencies.'}
        >
            {circular?.cycles && circular.cycles.length > 0 && (
                <section className="rounded-xl border border-red-100 bg-red-50/70 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-red-700">
                        <AlertTriangle className="h-4 w-4" />
                        <span className="text-sm font-semibold">{zh ? '发现循环依赖' : 'Circular Dependencies Detected'}</span>
                        <Tag label={String(circular.cycles.length)} variant="neutral" className="border-red-100 bg-white text-red-700" />
                    </div>
                    <div className="space-y-1">
                        {circular.cycles.slice(0, 5).map((cycle, i) => (
                            <p key={`${cycle.join('-')}-${i}`} className="truncate font-mono text-xs text-red-700">{cycle.join(' -> ')}</p>
                        ))}
                    </div>
                </section>
            )}

            <section className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
                <label className="mb-2 block text-sm font-medium text-neutral-950">{zh ? '选择包' : 'Select Package'}</label>
                <select
                    className="h-9 w-full rounded-full border border-black/[0.08] bg-white px-3 text-[13px] text-neutral-700 outline-none transition-colors hover:bg-neutral-50 focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                    value={selectedPkg}
                    onChange={(e) => setSelectedPkg(e.target.value)}
                >
                    <option value="">{zh ? '-- 选择一个包 --' : '-- Select a package --'}</option>
                    {packages?.map((p) => (
                        <option key={p.path} value={p.path}>{p.path}</option>
                    ))}
                </select>
            </section>

            {selectedPkg && importsLoading && (
                <div className="grid gap-3 md:grid-cols-2">
                    <CardSkeleton className="h-40" />
                    <CardSkeleton className="h-40" />
                </div>
            )}

            {selectedPkg && imports && (
                <div className="grid gap-3 md:grid-cols-2">
                    <SectionCard title={`${zh ? '依赖的包' : 'Imports'} (${imports.imports.length})`} icon={<ArrowUpRight className="h-4 w-4 text-sky-600" />}>
                        <PathList paths={imports.imports.map((imp) => `${imp.path}${imp.alias ? ` (as ${imp.alias})` : ''}`)} emptyLabel={zh ? '无' : 'None'} />
                    </SectionCard>
                    <SectionCard title={`${zh ? '被谁依赖' : 'Imported By'} (${imports.imported_by.length})`} icon={<ArrowDownLeft className="h-4 w-4 text-violet-600" />}>
                        <PathList paths={imports.imported_by.map((imp) => imp.path)} emptyLabel={zh ? '无' : 'None'} />
                    </SectionCard>
                </div>
            )}
        </PanelShell>
    )
}

function CallersPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const [funcId, setFuncId] = useState('')
    const [direction, setDirection] = useState<'callers' | 'callees'>('callers')

    const { data: result, isLoading } = useQuery({
        queryKey: ['analysis-call', codesetId, funcId, direction],
        queryFn: () => direction === 'callers'
            ? api.graph.analysis.callers(codesetId, funcId, 5)
            : api.graph.analysis.callees(codesetId, funcId, 5),
        enabled: !!funcId,
    })

    return (
        <PanelShell
            title={zh ? '调用链分析' : 'Call Chain Analysis'}
            description={zh ? '输入函数 ID，查看上游调用方或下游被调用函数。' : 'Enter a function ID to inspect upstream callers or downstream callees.'}
        >
            <div className="flex flex-col gap-3 rounded-xl border border-black/[0.07] bg-white p-3 shadow-sm md:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <Input
                        type="text"
                        className="h-9 rounded-full border-black/[0.08] bg-neutral-50/70 pl-9 font-mono text-[13px] focus-visible:ring-black/[0.08]"
                        placeholder={zh ? '输入函数 ID，如 func:pkg.FuncName' : 'Enter function ID, e.g. func:pkg.FuncName'}
                        value={funcId}
                        onChange={(e) => setFuncId(e.target.value)}
                    />
                </div>
                <div className="inline-flex h-9 shrink-0 overflow-hidden rounded-full border border-black/[0.08] bg-white p-0.5">
                    <button
                        type="button"
                        onClick={() => setDirection('callers')}
                        className={cn('rounded-full px-3 text-xs font-medium transition-colors', direction === 'callers' ? 'bg-black text-white' : 'text-neutral-500 hover:text-neutral-950')}
                    >
                        {zh ? '上游调用方' : 'Callers'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setDirection('callees')}
                        className={cn('rounded-full px-3 text-xs font-medium transition-colors', direction === 'callees' ? 'bg-black text-white' : 'text-neutral-500 hover:text-neutral-950')}
                    >
                        {zh ? '下游被调用' : 'Callees'}
                    </button>
                </div>
            </div>

            {isLoading && <CardSkeleton className="h-40" />}
            {result && result.length > 0 && (
                <TableShell>
                    <table className="w-full min-w-[640px] text-sm">
                        <thead className="bg-neutral-50 text-xs text-neutral-500">
                            <tr className="border-b border-black/[0.06]">
                                <th className="px-3 py-2 text-left font-medium">{zh ? '函数' : 'Function'}</th>
                                <th className="px-3 py-2 text-left font-medium">{zh ? '文件' : 'File'}</th>
                                <th className="px-3 py-2 text-right font-medium">{zh ? '深度' : 'Depth'}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
                            {result.map((r) => (
                                <tr key={r.id} className="hover:bg-neutral-50/70">
                                    <td className="max-w-[360px] truncate px-3 py-2 font-mono text-xs text-neutral-950">{r.name}</td>
                                    <td className="max-w-[260px] truncate px-3 py-2 text-xs text-neutral-500">{r.file}</td>
                                    <td className="px-3 py-2 text-right text-xs tabular-nums text-neutral-600">{r.depth}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </TableShell>
            )}
            {result && result.length === 0 && funcId && (
                <EmptyState title={zh ? '未找到结果' : 'No results found'} className="py-10" />
            )}
        </PanelShell>
    )
}

function QualityPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const { data: complexity } = useQuery({
        queryKey: ['analysis-complexity', codesetId],
        queryFn: () => api.graph.analysis.complexity(codesetId, 5, 30),
    })
    const { data: deadCode } = useQuery({
        queryKey: ['analysis-deadcode', codesetId],
        queryFn: () => api.graph.analysis.deadCode(codesetId),
    })
    const { data: writeConflicts } = useQuery({
        queryKey: ['analysis-write-conflicts', codesetId],
        queryFn: () => api.graph.analysis.writeConflicts(codesetId),
    })

    return (
        <PanelShell
            title={zh ? '质量分析' : 'Quality Analysis'}
            description={zh ? '查看高复杂度函数、潜在死代码和多写者字段。' : 'Review high-complexity functions, potential dead code, and multi-writer fields.'}
        >
            <SectionCard title={`${zh ? '高复杂度函数' : 'High Complexity Functions'} (${complexity?.length ?? 0})`} icon={<BarChart3 className="h-4 w-4 text-rose-500" />}>
                {complexity && complexity.length > 0 ? (
                    <TableShell compact>
                        <table className="w-full min-w-[620px] text-sm">
                            <thead className="bg-neutral-50 text-xs text-neutral-500">
                                <tr className="border-b border-black/[0.06]">
                                    <th className="px-3 py-2 text-left font-medium">{zh ? '函数' : 'Function'}</th>
                                    <th className="px-3 py-2 text-left font-medium">{zh ? '文件' : 'File'}</th>
                                    <th className="px-3 py-2 text-right font-medium">{zh ? '复杂度' : 'Complexity'}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-black/[0.06]">
                                {complexity.map((c) => (
                                    <tr key={c.id} className="hover:bg-neutral-50/70">
                                        <td className="max-w-[340px] truncate px-3 py-2 font-mono text-xs text-neutral-950">{c.name}</td>
                                        <td className="max-w-[260px] truncate px-3 py-2 text-xs text-neutral-500">{c.file}</td>
                                        <td className="px-3 py-2 text-right">
                                            <span className={cn(
                                                'rounded-full px-2 py-0.5 text-xs font-medium tabular-nums',
                                                c.count > 15 ? 'bg-red-50 text-red-700' : c.count > 10 ? 'bg-rose-50 text-rose-700' : 'bg-neutral-100 text-neutral-700'
                                            )}>
                                                {c.count}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </TableShell>
                ) : <InlineEmpty label={zh ? '无高复杂度函数' : 'No high-complexity functions'} />}
            </SectionCard>

            <div className="grid gap-3 xl:grid-cols-2">
                <SectionCard title={`${zh ? '潜在死代码' : 'Potential Dead Code'} (${deadCode?.length ?? 0})`} icon={<Skull className="h-4 w-4 text-neutral-500" />}>
                    {deadCode && deadCode.length > 0 ? (
                        <div className="space-y-1">
                            {deadCode.slice(0, 20).map((d) => (
                                <div key={d.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-neutral-50">
                                    <span className="min-w-0 flex-1 truncate font-mono text-neutral-950">{d.qualified_name || d.name}</span>
                                    <span className="max-w-[180px] shrink-0 truncate text-neutral-500">{d.file}</span>
                                </div>
                            ))}
                            {deadCode.length > 20 && <p className="px-2 pt-1 text-xs text-neutral-500">{zh ? `另有 ${deadCode.length - 20} 项` : `... +${deadCode.length - 20} more`}</p>}
                        </div>
                    ) : <InlineEmpty label={zh ? '未发现死代码' : 'No dead code detected'} />}
                </SectionCard>

                <SectionCard title={`${zh ? '写入冲突（多写者）' : 'Write Conflicts'} (${writeConflicts?.length ?? 0})`} icon={<AlertTriangle className="h-4 w-4 text-red-500" />}>
                    {writeConflicts && writeConflicts.length > 0 ? (
                        <div className="space-y-2">
                            {writeConflicts.slice(0, 10).map((wc) => (
                                <div key={wc.field_id} className="rounded-lg border border-black/[0.07] bg-white p-3">
                                    <p className="mb-1 font-mono text-xs font-medium text-neutral-950">{wc.field_name}</p>
                                    <p className="text-xs text-neutral-500">
                                        {zh ? '写入者' : 'Writers'}: {wc.writers.join(', ')}
                                    </p>
                                </div>
                            ))}
                        </div>
                    ) : <InlineEmpty label={zh ? '无写入冲突' : 'No write conflicts'} />}
                </SectionCard>
            </div>
        </PanelShell>
    )
}

function ConcurrencyPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const { data: goroutines } = useQuery({
        queryKey: ['analysis-goroutines', codesetId],
        queryFn: () => api.graph.analysis.goroutines(codesetId),
    })

    return (
        <PanelShell
            title={zh ? '并发分析' : 'Concurrency Analysis'}
            description={zh ? '列出 goroutine 启动者、目标函数和文件位置。' : 'List goroutine launchers, target functions, and file locations.'}
        >
            <SectionCard title={`${zh ? 'Goroutine 启动点' : 'Goroutine Launch Points'} (${goroutines?.length ?? 0})`} icon={<Activity className="h-4 w-4 text-sky-600" />}>
                {goroutines && goroutines.length > 0 ? (
                    <TableShell compact>
                        <table className="w-full min-w-[720px] text-sm">
                            <thead className="bg-neutral-50 text-xs text-neutral-500">
                                <tr className="border-b border-black/[0.06]">
                                    <th className="px-3 py-2 text-left font-medium">{zh ? '启动者' : 'Launcher'}</th>
                                    <th className="px-3 py-2 text-center font-medium"></th>
                                    <th className="px-3 py-2 text-left font-medium">{zh ? '目标函数' : 'Target'}</th>
                                    <th className="px-3 py-2 text-left font-medium">{zh ? '文件' : 'File'}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-black/[0.06]">
                                {goroutines.map((g, i) => (
                                    <tr key={`${g.launcher_name}-${g.target_name}-${i}`} className="hover:bg-neutral-50/70">
                                        <td className="max-w-[240px] truncate px-3 py-2 font-mono text-xs text-neutral-950">{g.launcher_name}</td>
                                        <td className="px-3 py-2 text-center"><ChevronRight className="inline h-3 w-3 text-neutral-400" /></td>
                                        <td className="max-w-[240px] truncate px-3 py-2 font-mono text-xs text-neutral-950">{g.target_name}</td>
                                        <td className="max-w-[180px] truncate px-3 py-2 text-xs text-neutral-500">{g.file}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </TableShell>
                ) : <InlineEmpty label={zh ? '未发现 goroutine 启动' : 'No goroutine launches detected'} />}
            </SectionCard>
        </PanelShell>
    )
}

function SnapshotsPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const { data: snapshots } = useQuery({
        queryKey: ['analysis-snapshots', codesetId],
        queryFn: () => api.graph.analysis.snapshots(codesetId),
    })

    return (
        <PanelShell
            title={zh ? '版本快照' : 'Analysis Snapshots'}
            description={zh ? '查看图谱快照版本、节点边规模和增删改统计。' : 'Review graph snapshot versions, node/edge scale, and delta counts.'}
        >
            {snapshots && snapshots.length > 0 ? (
                <TableShell>
                    <table className="w-full min-w-[820px] text-sm">
                        <thead className="bg-neutral-50 text-xs text-neutral-500">
                            <tr className="border-b border-black/[0.06]">
                                <th className="px-3 py-2 text-left font-medium">V</th>
                                <th className="px-3 py-2 text-left font-medium">{zh ? '状态' : 'Status'}</th>
                                <th className="px-3 py-2 text-right font-medium">{zh ? '节点' : 'Nodes'}</th>
                                <th className="px-3 py-2 text-right font-medium">{zh ? '边' : 'Edges'}</th>
                                <th className="px-3 py-2 text-right font-medium">{zh ? '新增' : 'Added'}</th>
                                <th className="px-3 py-2 text-right font-medium">{zh ? '修改' : 'Modified'}</th>
                                <th className="px-3 py-2 text-right font-medium">{zh ? '删除' : 'Removed'}</th>
                                <th className="px-3 py-2 text-left font-medium">{zh ? '语言' : 'Lang'}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
                            {snapshots.map((s) => (
                                <tr key={s.id} className="hover:bg-neutral-50/70">
                                    <td className="px-3 py-2 text-xs font-medium text-neutral-950">v{s.version}</td>
                                    <td className="px-3 py-2">
                                        <span className={cn(
                                            'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                            s.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500'
                                        )}>
                                            {s.status}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2 text-right text-xs tabular-nums text-neutral-600">{s.node_count.toLocaleString()}</td>
                                    <td className="px-3 py-2 text-right text-xs tabular-nums text-neutral-600">{s.edge_count.toLocaleString()}</td>
                                    <td className="px-3 py-2 text-right text-xs tabular-nums text-emerald-600">+{s.nodes_added}</td>
                                    <td className="px-3 py-2 text-right text-xs tabular-nums text-sky-600">~{s.nodes_modified}</td>
                                    <td className="px-3 py-2 text-right text-xs tabular-nums text-red-600">-{s.nodes_removed}</td>
                                    <td className="px-3 py-2 text-xs text-neutral-600">{s.language}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </TableShell>
            ) : <EmptyState title={zh ? '暂无快照数据' : 'No snapshots yet'} className="py-12" />}
        </PanelShell>
    )
}

function PanelShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.06] pb-3">
                <div>
                    <h2 className="text-base font-semibold text-neutral-950">{title}</h2>
                    <p className="mt-1 text-sm leading-6 text-neutral-500">{description}</p>
                </div>
            </div>
            {children}
        </div>
    )
}

function SectionCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
    return (
        <section className="rounded-xl border border-black/[0.07] bg-white shadow-sm">
            <div className="flex items-center gap-2 border-b border-black/[0.06] bg-neutral-50/70 px-4 py-3">
                {icon}
                <h3 className="text-sm font-semibold text-neutral-950">{title}</h3>
            </div>
            <div className="p-4">
                {children}
            </div>
        </section>
    )
}

function TableShell({ children, compact }: { children: ReactNode; compact?: boolean }) {
    return (
        <div className={cn('overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm', compact && 'shadow-none')}>
            <div className="overflow-x-auto">
                {children}
            </div>
        </div>
    )
}

function StatCard({ icon, label, value, loading }: { icon: ReactNode; label: string; value: number; loading?: boolean }) {
    return (
        <div className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center gap-2 text-neutral-500">
                <span className="rounded-md border border-black/[0.06] bg-neutral-50 p-1 text-neutral-400">{icon}</span>
                <span className="text-xs font-medium">{label}</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums text-neutral-950">
                {loading ? '-' : value.toLocaleString()}
            </p>
        </div>
    )
}

function DenseList({
    items,
    loadingLabel,
    emptyLabel,
}: {
    items?: Array<{ key: string; left: string; right: string; index?: number }>
    loadingLabel: string
    emptyLabel: string
}) {
    if (!items) return <p className="text-sm text-neutral-500">{loadingLabel}</p>
    if (items.length === 0) return <InlineEmpty label={emptyLabel} />

    return (
        <div className="space-y-1">
            {items.map((item) => (
                <div key={item.key} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-neutral-50">
                    {item.index ? <span className="w-5 text-right font-mono text-[10px] tabular-nums text-neutral-400">{item.index}</span> : null}
                    <span className="min-w-0 flex-1 truncate font-mono text-neutral-950">{item.left}</span>
                    <span className="shrink-0 text-neutral-500">{item.right}</span>
                </div>
            ))}
        </div>
    )
}

function PathList({ paths, emptyLabel }: { paths: string[]; emptyLabel: string }) {
    if (paths.length === 0) return <InlineEmpty label={emptyLabel} />

    return (
        <div className="space-y-1">
            {paths.map((path) => (
                <p key={path} className="truncate rounded-md px-2 py-1.5 font-mono text-xs text-neutral-950 hover:bg-neutral-50">{path}</p>
            ))}
        </div>
    )
}

function InlineEmpty({ label }: { label: string }) {
    return (
        <div className="rounded-lg border border-dashed border-black/[0.08] bg-neutral-50/70 px-3 py-8 text-center text-sm text-neutral-500">
            {label}
        </div>
    )
}
