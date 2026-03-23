'use client'

import { useState, useEffect } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    GitBranch, Search, AlertTriangle, Zap, Shield, Activity,
    ChevronRight, ArrowUpRight, ArrowDownLeft, Package, FileCode,
    GitPullRequest, Skull, BarChart3, Layers
} from 'lucide-react'
import { api, AnalysisPackage, AnalysisHotspot, AnalysisCoupling, AnalysisEntity, AnalysisWriteConflict, AnalysisGoroutineLaunch, AnalysisSnapshot } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

type Panel = 'overview' | 'deps' | 'callers' | 'quality' | 'concurrency' | 'snapshots'

export default function AnalysisPage() {
    const { locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string
    const [activePanel, setActivePanel] = useState<Panel>('overview')
    const zh = locale === 'zh'

    const panels: { key: Panel; icon: React.ReactNode; label: string }[] = [
        { key: 'overview', icon: <Layers className="h-4 w-4" />, label: zh ? '总览' : 'Overview' },
        { key: 'deps', icon: <GitBranch className="h-4 w-4" />, label: zh ? '依赖分析' : 'Dependencies' },
        { key: 'callers', icon: <GitPullRequest className="h-4 w-4" />, label: zh ? '调用链' : 'Call Chain' },
        { key: 'quality', icon: <Shield className="h-4 w-4" />, label: zh ? '质量分析' : 'Quality' },
        { key: 'concurrency', icon: <Activity className="h-4 w-4" />, label: zh ? '并发分析' : 'Concurrency' },
        { key: 'snapshots', icon: <BarChart3 className="h-4 w-4" />, label: zh ? '版本快照' : 'Snapshots' },
    ]

    return (
        <div className="flex gap-4 h-[calc(100vh-160px)]">
            {/* Left sidebar: panel selector */}
            <div className="w-48 shrink-0 space-y-1">
                {panels.map((p) => (
                    <button
                        key={p.key}
                        onClick={() => setActivePanel(p.key)}
                        className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                            activePanel === p.key
                                ? 'bg-foreground/[0.06] font-medium text-foreground'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        }`}
                    >
                        {p.icon}
                        {p.label}
                    </button>
                ))}
            </div>

            {/* Right content */}
            <div className="flex-1 overflow-auto rounded-xl border bg-background p-6">
                {activePanel === 'overview' && <OverviewPanel codesetId={codesetId} zh={zh} />}
                {activePanel === 'deps' && <DepsPanel codesetId={codesetId} zh={zh} />}
                {activePanel === 'callers' && <CallersPanel codesetId={codesetId} zh={zh} />}
                {activePanel === 'quality' && <QualityPanel codesetId={codesetId} zh={zh} />}
                {activePanel === 'concurrency' && <ConcurrencyPanel codesetId={codesetId} zh={zh} />}
                {activePanel === 'snapshots' && <SnapshotsPanel codesetId={codesetId} zh={zh} />}
            </div>
        </div>
    )
}

// ──────────────────────────────────────────────
// Overview Panel
// ──────────────────────────────────────────────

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
        <div className="space-y-6">
            <h2 className="text-lg font-semibold">{zh ? '项目总览' : 'Project Overview'}</h2>

            {/* Stats grid */}
            <div className="grid grid-cols-4 gap-4">
                <StatCard icon={<Package />} label={zh ? '包' : 'Packages'} value={packages?.length ?? 0} loading={pkgLoading} />
                <StatCard icon={<FileCode />} label={zh ? '文件' : 'Files'} value={totalFiles} loading={pkgLoading} />
                <StatCard icon={<Layers />} label={zh ? '类型' : 'Types'} value={totalTypes} loading={pkgLoading} />
                <StatCard icon={<Zap />} label={zh ? '函数' : 'Functions'} value={totalFuncs} loading={pkgLoading} />
            </div>

            {/* Two column: Hotspots + Coupling */}
            <div className="grid grid-cols-2 gap-6">
                <div>
                    <h3 className="text-sm font-medium mb-3">{zh ? '调用热点 Top 10' : 'Call Hotspots Top 10'}</h3>
                    <div className="space-y-1.5">
                        {hotspots?.map((h, i) => (
                            <div key={h.id} className="flex items-center gap-2 text-sm">
                                <span className="w-5 text-right text-muted-foreground text-xs">{i + 1}</span>
                                <span className="flex-1 truncate font-mono text-xs">{h.name}</span>
                                <span className="text-muted-foreground text-xs">{h.count} calls</span>
                            </div>
                        )) ?? <p className="text-sm text-muted-foreground">{zh ? '加载中...' : 'Loading...'}</p>}
                    </div>
                </div>
                <div>
                    <h3 className="text-sm font-medium mb-3">{zh ? '包耦合度 Top 10' : 'Package Coupling Top 10'}</h3>
                    <div className="space-y-1.5">
                        {coupling?.slice(0, 10).map((c) => (
                            <div key={c.package_path} className="flex items-center gap-2 text-sm">
                                <span className="flex-1 truncate font-mono text-xs">{c.package_path.split('/').pop()}</span>
                                <span className="text-xs text-muted-foreground">
                                    Ca={c.afferent_coupling} Ce={c.efferent_coupling} I={c.instability.toFixed(2)}
                                </span>
                            </div>
                        )) ?? <p className="text-sm text-muted-foreground">{zh ? '加载中...' : 'Loading...'}</p>}
                    </div>
                </div>
            </div>
        </div>
    )
}

// ──────────────────────────────────────────────
// Dependency Panel
// ──────────────────────────────────────────────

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
        <div className="space-y-6">
            <h2 className="text-lg font-semibold">{zh ? '依赖分析' : 'Dependency Analysis'}</h2>

            {/* Circular deps alert */}
            {circular?.cycles && circular.cycles.length > 0 && (
                <div className="rounded-lg border border-yellow-300 bg-yellow-50 dark:bg-yellow-900/20 p-4">
                    <div className="flex items-center gap-2 text-yellow-700 dark:text-yellow-400 mb-2">
                        <AlertTriangle className="h-4 w-4" />
                        <span className="font-medium text-sm">{zh ? '发现循环依赖' : 'Circular Dependencies Detected'} ({circular.cycles.length})</span>
                    </div>
                    <div className="space-y-1">
                        {circular.cycles.slice(0, 5).map((cycle, i) => (
                            <p key={i} className="text-xs font-mono text-yellow-600 dark:text-yellow-300">{cycle.join(' → ')}</p>
                        ))}
                    </div>
                </div>
            )}

            {/* Package selector */}
            <div>
                <label className="text-sm font-medium mb-1 block">{zh ? '选择包' : 'Select Package'}</label>
                <select
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    value={selectedPkg}
                    onChange={(e) => setSelectedPkg(e.target.value)}
                >
                    <option value="">{zh ? '-- 选择一个包 --' : '-- Select a package --'}</option>
                    {packages?.map((p) => (
                        <option key={p.path} value={p.path}>{p.path}</option>
                    ))}
                </select>
            </div>

            {/* Import results */}
            {selectedPkg && imports && (
                <div className="grid grid-cols-2 gap-6">
                    <div>
                        <h3 className="text-sm font-medium mb-2 flex items-center gap-1">
                            <ArrowUpRight className="h-3.5 w-3.5" /> {zh ? '依赖的包' : 'Imports'} ({imports.imports.length})
                        </h3>
                        <div className="space-y-1">
                            {imports.imports.map((imp) => (
                                <p key={imp.path} className="text-xs font-mono truncate">{imp.path}{imp.alias ? ` (as ${imp.alias})` : ''}</p>
                            ))}
                            {imports.imports.length === 0 && <p className="text-xs text-muted-foreground">{zh ? '无' : 'None'}</p>}
                        </div>
                    </div>
                    <div>
                        <h3 className="text-sm font-medium mb-2 flex items-center gap-1">
                            <ArrowDownLeft className="h-3.5 w-3.5" /> {zh ? '被谁依赖' : 'Imported By'} ({imports.imported_by.length})
                        </h3>
                        <div className="space-y-1">
                            {imports.imported_by.map((imp) => (
                                <p key={imp.path} className="text-xs font-mono truncate">{imp.path}</p>
                            ))}
                            {imports.imported_by.length === 0 && <p className="text-xs text-muted-foreground">{zh ? '无' : 'None'}</p>}
                        </div>
                    </div>
                </div>
            )}
            {selectedPkg && importsLoading && <p className="text-sm text-muted-foreground">{zh ? '加载中...' : 'Loading...'}</p>}
        </div>
    )
}

// ──────────────────────────────────────────────
// Call Chain Panel
// ──────────────────────────────────────────────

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
        <div className="space-y-6">
            <h2 className="text-lg font-semibold">{zh ? '调用链分析' : 'Call Chain Analysis'}</h2>

            <div className="flex gap-3">
                <input
                    type="text"
                    className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    placeholder={zh ? '输入函数 ID，如 func:pkg.FuncName' : 'Enter function ID, e.g. func:pkg.FuncName'}
                    value={funcId}
                    onChange={(e) => setFuncId(e.target.value)}
                />
                <div className="flex rounded-lg border overflow-hidden">
                    <button
                        onClick={() => setDirection('callers')}
                        className={`px-3 py-2 text-xs font-medium ${direction === 'callers' ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        {zh ? '上游调用方' : 'Callers'}
                    </button>
                    <button
                        onClick={() => setDirection('callees')}
                        className={`px-3 py-2 text-xs font-medium ${direction === 'callees' ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        {zh ? '下游被调用' : 'Callees'}
                    </button>
                </div>
            </div>

            {isLoading && <p className="text-sm text-muted-foreground">{zh ? '查询中...' : 'Querying...'}</p>}
            {result && result.length > 0 && (
                <div className="rounded-lg border overflow-hidden">
                    <table className="w-full text-sm">
                        <thead className="bg-muted/50">
                            <tr>
                                <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '函数' : 'Function'}</th>
                                <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '文件' : 'File'}</th>
                                <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '深度' : 'Depth'}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {result.map((r) => (
                                <tr key={r.id} className="border-t">
                                    <td className="px-3 py-1.5 font-mono text-xs truncate max-w-[300px]">{r.name}</td>
                                    <td className="px-3 py-1.5 text-xs text-muted-foreground truncate max-w-[200px]">{r.file}</td>
                                    <td className="px-3 py-1.5 text-xs text-right">{r.depth}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {result && result.length === 0 && funcId && (
                <p className="text-sm text-muted-foreground">{zh ? '未找到结果' : 'No results found'}</p>
            )}
        </div>
    )
}

// ──────────────────────────────────────────────
// Quality Panel
// ──────────────────────────────────────────────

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
        <div className="space-y-6">
            <h2 className="text-lg font-semibold">{zh ? '质量分析' : 'Quality Analysis'}</h2>

            {/* Complexity */}
            <div>
                <h3 className="text-sm font-medium mb-2 flex items-center gap-1">
                    <BarChart3 className="h-3.5 w-3.5" /> {zh ? '高复杂度函数' : 'High Complexity Functions'} ({complexity?.length ?? 0})
                </h3>
                {complexity && complexity.length > 0 ? (
                    <div className="rounded-lg border overflow-hidden">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/50">
                                <tr>
                                    <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '函数' : 'Function'}</th>
                                    <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '文件' : 'File'}</th>
                                    <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '复杂度' : 'Complexity'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {complexity.map((c) => (
                                    <tr key={c.id} className="border-t">
                                        <td className="px-3 py-1.5 font-mono text-xs truncate max-w-[300px]">{c.name}</td>
                                        <td className="px-3 py-1.5 text-xs text-muted-foreground truncate max-w-[200px]">{c.file}</td>
                                        <td className="px-3 py-1.5 text-xs text-right">
                                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${c.count > 15 ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' : c.count > 10 ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' : 'bg-muted text-foreground'}`}>
                                                {c.count}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="text-sm text-muted-foreground">{zh ? '无高复杂度函数' : 'No high-complexity functions'}</p>}
            </div>

            {/* Dead Code */}
            <div>
                <h3 className="text-sm font-medium mb-2 flex items-center gap-1">
                    <Skull className="h-3.5 w-3.5" /> {zh ? '潜在死代码' : 'Potential Dead Code'} ({deadCode?.length ?? 0})
                </h3>
                {deadCode && deadCode.length > 0 ? (
                    <div className="space-y-1">
                        {deadCode.slice(0, 20).map((d) => (
                            <div key={d.id} className="flex items-center gap-2 text-xs">
                                <span className="font-mono truncate flex-1">{d.qualified_name || d.name}</span>
                                <span className="text-muted-foreground truncate max-w-[150px]">{d.file}</span>
                            </div>
                        ))}
                        {deadCode.length > 20 && <p className="text-xs text-muted-foreground">... +{deadCode.length - 20} more</p>}
                    </div>
                ) : <p className="text-sm text-muted-foreground">{zh ? '未发现死代码' : 'No dead code detected'}</p>}
            </div>

            {/* Write Conflicts */}
            <div>
                <h3 className="text-sm font-medium mb-2 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" /> {zh ? '写入冲突（多写者）' : 'Write Conflicts'} ({writeConflicts?.length ?? 0})
                </h3>
                {writeConflicts && writeConflicts.length > 0 ? (
                    <div className="space-y-2">
                        {writeConflicts.slice(0, 10).map((wc) => (
                            <div key={wc.field_id} className="rounded-lg border p-3">
                                <p className="font-mono text-xs font-medium mb-1">{wc.field_name}</p>
                                <p className="text-xs text-muted-foreground">
                                    {zh ? '写入者' : 'Writers'}: {wc.writers.join(', ')}
                                </p>
                            </div>
                        ))}
                    </div>
                ) : <p className="text-sm text-muted-foreground">{zh ? '无写入冲突' : 'No write conflicts'}</p>}
            </div>
        </div>
    )
}

// ──────────────────────────────────────────────
// Concurrency Panel
// ──────────────────────────────────────────────

function ConcurrencyPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const { data: goroutines } = useQuery({
        queryKey: ['analysis-goroutines', codesetId],
        queryFn: () => api.graph.analysis.goroutines(codesetId),
    })

    return (
        <div className="space-y-6">
            <h2 className="text-lg font-semibold">{zh ? '并发分析' : 'Concurrency Analysis'}</h2>

            <div>
                <h3 className="text-sm font-medium mb-2 flex items-center gap-1">
                    <Activity className="h-3.5 w-3.5" /> {zh ? 'Goroutine 启动点' : 'Goroutine Launch Points'} ({goroutines?.length ?? 0})
                </h3>
                {goroutines && goroutines.length > 0 ? (
                    <div className="rounded-lg border overflow-hidden">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/50">
                                <tr>
                                    <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '启动者' : 'Launcher'}</th>
                                    <th className="text-center px-3 py-2 font-medium text-xs"></th>
                                    <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '目标函数' : 'Target'}</th>
                                    <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '文件' : 'File'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {goroutines.map((g, i) => (
                                    <tr key={i} className="border-t">
                                        <td className="px-3 py-1.5 font-mono text-xs truncate max-w-[200px]">{g.launcher_name}</td>
                                        <td className="px-3 py-1.5 text-center"><ChevronRight className="h-3 w-3 text-muted-foreground inline" /></td>
                                        <td className="px-3 py-1.5 font-mono text-xs truncate max-w-[200px]">{g.target_name}</td>
                                        <td className="px-3 py-1.5 text-xs text-muted-foreground truncate max-w-[150px]">{g.file}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="text-sm text-muted-foreground">{zh ? '未发现 goroutine 启动' : 'No goroutine launches detected'}</p>}
            </div>
        </div>
    )
}

// ──────────────────────────────────────────────
// Snapshots Panel
// ──────────────────────────────────────────────

function SnapshotsPanel({ codesetId, zh }: { codesetId: string; zh: boolean }) {
    const { data: snapshots } = useQuery({
        queryKey: ['analysis-snapshots', codesetId],
        queryFn: () => api.graph.analysis.snapshots(codesetId),
    })

    return (
        <div className="space-y-6">
            <h2 className="text-lg font-semibold">{zh ? '版本快照' : 'Analysis Snapshots'}</h2>

            {snapshots && snapshots.length > 0 ? (
                <div className="rounded-lg border overflow-hidden">
                    <table className="w-full text-sm">
                        <thead className="bg-muted/50">
                            <tr>
                                <th className="text-left px-3 py-2 font-medium text-xs">V</th>
                                <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '状态' : 'Status'}</th>
                                <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '节点' : 'Nodes'}</th>
                                <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '边' : 'Edges'}</th>
                                <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '新增' : 'Added'}</th>
                                <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '修改' : 'Modified'}</th>
                                <th className="text-right px-3 py-2 font-medium text-xs">{zh ? '删除' : 'Removed'}</th>
                                <th className="text-left px-3 py-2 font-medium text-xs">{zh ? '语言' : 'Lang'}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {snapshots.map((s) => (
                                <tr key={s.id} className="border-t">
                                    <td className="px-3 py-1.5 text-xs font-medium">v{s.version}</td>
                                    <td className="px-3 py-1.5">
                                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${s.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-muted text-muted-foreground'}`}>
                                            {s.status}
                                        </span>
                                    </td>
                                    <td className="px-3 py-1.5 text-xs text-right">{s.node_count.toLocaleString()}</td>
                                    <td className="px-3 py-1.5 text-xs text-right">{s.edge_count.toLocaleString()}</td>
                                    <td className="px-3 py-1.5 text-xs text-right text-green-600">+{s.nodes_added}</td>
                                    <td className="px-3 py-1.5 text-xs text-right text-yellow-600">~{s.nodes_modified}</td>
                                    <td className="px-3 py-1.5 text-xs text-right text-red-600">-{s.nodes_removed}</td>
                                    <td className="px-3 py-1.5 text-xs">{s.language}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : <p className="text-sm text-muted-foreground">{zh ? '暂无快照数据' : 'No snapshots yet'}</p>}
        </div>
    )
}

// ──────────────────────────────────────────────
// Shared components
// ──────────────────────────────────────────────

function StatCard({ icon, label, value, loading }: { icon: React.ReactNode; label: string; value: number; loading?: boolean }) {
    return (
        <div className="rounded-xl border bg-background p-4">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
                <span className="h-4 w-4">{icon}</span>
                <span className="text-xs font-medium">{label}</span>
            </div>
            <p className="text-2xl font-bold tabular-nums">
                {loading ? '—' : value.toLocaleString()}
            </p>
        </div>
    )
}
