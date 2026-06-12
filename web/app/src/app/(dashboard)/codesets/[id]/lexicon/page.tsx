'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
    AlertCircle,
    CheckCircle2,
    Download,
    ExternalLink,
    FileText,
    Loader2,
    Search,
    XCircle,
} from 'lucide-react'
import { ApiError, api, type ArtifactTrackRun, type LexiconExportFile, type LexiconTerm } from '@/lib/api'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { triggerBrowserDownload } from '../_components'

const PAGE_SIZE = 50
const PROJECT_PREVIEW_SIZE = 40
const PROJECT_EXPANDED_PAGE_SIZE = 200
type EntryKind = 'concept' | 'symbol'
type ScopeLevel = 'project' | 'module' | 'file'

const SCOPE_LEVELS: Array<{ value: ScopeLevel; label: string; description: string }> = [
    { value: 'project', label: '项目级', description: '全局术语' },
    { value: 'module', label: '模块级', description: '按模块' },
    { value: 'file', label: '文件级', description: '按文件' },
]

const SCOPE_LABELS: Record<ScopeLevel, string> = {
    project: '项目级',
    module: '模块级',
    file: '文件级',
}

function statusClass(status: string) {
    switch (status) {
        case 'succeeded':
            return 'border-emerald-200 bg-emerald-50 text-emerald-700'
        case 'running':
            return 'border-sky-200 bg-sky-50 text-sky-700'
        case 'failed':
            return 'border-red-200 bg-red-50 text-red-700'
        case 'partial':
            return 'border-amber-200 bg-amber-50 text-amber-700'
        case 'skipped':
            return 'border-slate-200 bg-slate-50 text-slate-700'
        default:
            return 'border-muted bg-muted/60 text-muted-foreground'
    }
}

function StatusIcon({ status }: { status: string }) {
    if (status === 'running') return <Loader2 className="h-3.5 w-3.5 animate-spin" />
    if (status === 'succeeded') return <CheckCircle2 className="h-3.5 w-3.5" />
    if (status === 'failed') return <XCircle className="h-3.5 w-3.5" />
    if (status === 'partial') return <AlertCircle className="h-3.5 w-3.5" />
    return <FileText className="h-3.5 w-3.5" />
}

const TRACK_ORDER = ['enrich', 'lexicon', 'profile', 'diagram']
const TRACK_LABEL: Record<string, string> = {
    enrich: '语义增强',
    lexicon: '术语册',
    profile: '项目画像',
    diagram: '架构图',
}

function ArtifactStatusBar({ runs, overall, projectId }: { runs: ArtifactTrackRun[]; overall: string; projectId: string }) {
    const queryClient = useQueryClient()
    const byTrack = new Map(runs.map((run) => [run.track, run]))

    const rerunMutation = useMutation({
        mutationFn: (track: string) => api.artifacts.rerunTrack(projectId, track),
        onSuccess: (_data, track) => {
            queryClient.invalidateQueries({ queryKey: ['artifact-runs', projectId] })
            toast.success(`${TRACK_LABEL[track] ?? track} 重跑已触发`)
        },
        onError: (err, track) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(`${TRACK_LABEL[track] ?? track}：该轨已在运行`)
            } else {
                toast.error(err instanceof Error ? err.message : '重跑触发失败')
            }
        },
    })

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-sm font-medium text-foreground">产物状态</div>
                <Badge variant="outline" className={cn('border', statusClass(overall))}>{overall}</Badge>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {TRACK_ORDER.map((track) => {
                    const run = byTrack.get(track)
                    const status = run?.status || 'pending'
                    const isActive = status === 'running' || status === 'pending'
                    return (
                        <div key={track} className={cn('flex min-w-0 items-center justify-between rounded-md border px-3 py-2', statusClass(status))}>
                            <div className="flex min-w-0 items-center gap-2">
                                <StatusIcon status={status} />
                                <span className="truncate text-sm font-medium">{TRACK_LABEL[track] ?? track}</span>
                            </div>
                            <button
                                onClick={() => rerunMutation.mutate(track)}
                                disabled={isActive || rerunMutation.isPending}
                                title="重跑"
                                className="shrink-0 ml-1 rounded px-1.5 py-0.5 text-xs font-medium transition-colors hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {rerunMutation.isPending && rerunMutation.variables === track ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                ) : '重跑'}
                            </button>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

function ScopeTree({
    terms,
    availableScopes,
    activeScope,
    activeScopeTotal,
    selectedScopeRef,
    onScopeChange,
    onSelect,
}: {
    terms: LexiconTerm[]
    availableScopes: string[]
    activeScope: ScopeLevel
    activeScopeTotal: number
    selectedScopeRef: string
    onScopeChange: (scope: ScopeLevel) => void
    onSelect: (scopeRef: string) => void
}) {
    const groups = useMemo(() => {
        if (activeScope === 'project') {
            return []
        }
        const map = new Map<string, number>()
        for (const term of terms) {
            if (term.scope !== activeScope) continue
            const key = term.scope_ref || term.scope
            map.set(key, (map.get(key) || 0) + 1)
        }
        return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
    }, [activeScope, terms])

    const allLabel = activeScope === 'project' ? '项目级术语' : `全部${SCOPE_LABELS[activeScope]}`

    return (
        <div className="rounded-md border border-border bg-background p-2">
            <div className="grid grid-cols-3 gap-1 rounded-md bg-muted/50 p-1">
                {SCOPE_LEVELS.map((scope) => {
                    const isAvailable = availableScopes.length === 0 || availableScopes.includes(scope.value)
                    return (
                        <button
                            key={scope.value}
                            type="button"
                            onClick={() => onScopeChange(scope.value)}
                            className={cn(
                                'min-w-0 rounded-md px-2 py-2 text-center text-xs transition-colors',
                                activeScope === scope.value
                                    ? 'border border-primary/20 bg-background font-medium text-primary shadow-sm'
                                    : 'text-muted-foreground hover:bg-background/70 hover:text-foreground',
                                !isAvailable && 'opacity-60'
                            )}
                        >
                            <span className="block truncate">{scope.label}</span>
                            <span className="mt-0.5 block truncate text-[10px] font-normal">{scope.description}</span>
                        </button>
                    )
                })}
            </div>
            <button
                type="button"
                onClick={() => onSelect('')}
                className={cn(
                    'mt-2 flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm',
                    selectedScopeRef === '' ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
            >
                <span>{allLabel}</span>
                <span className="text-xs tabular-nums">{activeScopeTotal}</span>
            </button>
            {activeScope !== 'project' ? (
                <div className="mt-2 max-h-[420px] overflow-auto border-t border-border pt-2">
                    {groups.map(([scopeRef, count]) => (
                        <button
                            key={scopeRef}
                            type="button"
                            onClick={() => onSelect(scopeRef)}
                            className={cn(
                                'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm',
                                selectedScopeRef === scopeRef
                                    ? 'bg-muted font-medium text-foreground'
                                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                            )}
                        >
                            <span className="min-w-0 truncate">{scopeRef}</span>
                            <span className="shrink-0 text-xs tabular-nums">{count}</span>
                        </button>
                    ))}
                    {groups.length === 0 ? (
                        <div className="px-3 py-6 text-center text-xs text-muted-foreground">暂无{SCOPE_LABELS[activeScope]}分组</div>
                    ) : null}
                </div>
            ) : null}
        </div>
    )
}

function EvidenceLinks({ term, projectId }: { term: LexiconTerm; projectId: string }) {
    const evidence = term.evidence.filter((item) => item.file)
    if (evidence.length === 0) return <span className="text-muted-foreground">-</span>
    return (
        <div className="flex flex-wrap gap-1.5">
            {evidence.slice(0, 3).map((item, index) => {
                const href = `/codesets/${projectId}/files?path=${encodeURIComponent(item.file || '')}${item.start_line ? `&line=${item.start_line}` : ''}`
                return (
                    <Link
                        key={`${item.file}-${item.start_line}-${index}`}
                        href={href}
                        className="inline-flex max-w-[220px] items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs text-foreground hover:bg-muted"
                    >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.file}{item.start_line ? `:${item.start_line}` : ''}</span>
                    </Link>
                )
            })}
        </div>
    )
}

export default function CodesetLexiconPage() {
    const params = useParams()
    const projectId = params.id as string
    const [page, setPage] = useState(1)
    const [query, setQuery] = useState('')
    const [domain, setDomain] = useState('')
    const [activeScope, setActiveScope] = useState<ScopeLevel>('project')
    const [scopeRef, setScopeRef] = useState('')
    const [entryKind, setEntryKind] = useState<EntryKind>('concept')
    const [projectExpanded, setProjectExpanded] = useState(false)
    const isProjectScope = activeScope === 'project'
    const pageSize = isProjectScope ? (projectExpanded ? PROJECT_EXPANDED_PAGE_SIZE : PROJECT_PREVIEW_SIZE) : PAGE_SIZE

    const lexiconQuery = useQuery({
        queryKey: ['lexicon', projectId, entryKind, activeScope, scopeRef, page, pageSize, query, domain],
        queryFn: () => api.lexicon.list(projectId, {
            page,
            page_size: pageSize,
            entry_kind: entryKind,
            scope: activeScope,
            q: query || undefined,
            domain: entryKind === 'concept' ? domain || undefined : undefined,
            scope_ref: isProjectScope ? undefined : scopeRef || undefined,
        }),
    })

    const scopeTreeQuery = useQuery({
        queryKey: ['lexicon-scope-tree', projectId, entryKind, activeScope, query, domain],
        queryFn: () => api.lexicon.list(projectId, {
            page: 1,
            page_size: PROJECT_EXPANDED_PAGE_SIZE,
            entry_kind: entryKind,
            scope: activeScope,
            q: query || undefined,
            domain: entryKind === 'concept' ? domain || undefined : undefined,
        }),
    })

    const statusQuery = useQuery({
        queryKey: ['artifact-runs', projectId],
        queryFn: () => api.artifacts.runs(projectId),
        refetchInterval: (query) => {
            const data = query.state.data
            return data?.overall_status === 'running' || data?.overall_status === 'pending' ? 5000 : false
        },
    })

    const downloadExport = async (file: LexiconExportFile | undefined, filename: string) => {
        if (!file?.path) return
        const response = await api.space.content(projectId, file.path)
        triggerBrowserDownload(new Blob([response.content], { type: file.mime_type || 'text/plain;charset=utf-8' }), filename)
    }

    const terms = lexiconQuery.data?.terms || []
    const totalTerms = lexiconQuery.data?.total || 0
    const totalPages = Math.max(1, Math.ceil(totalTerms / pageSize))
    const scopeTreeTerms = scopeTreeQuery.data?.terms || terms
    const scopeTreeTotal = scopeTreeQuery.data?.total || (activeScope === 'project' ? totalTerms : scopeTreeTerms.length)
    const availableScopes = lexiconQuery.data?.facets.scopes || scopeTreeQuery.data?.facets.scopes || []
    const isConceptTab = entryKind === 'concept'
    const exportMarkdown = isConceptTab ? lexiconQuery.data?.exports.markdown : lexiconQuery.data?.exports.symbols_markdown
    const exportCSV = isConceptTab ? lexiconQuery.data?.exports.csv : lexiconQuery.data?.exports.symbols_csv
    const markdownFilename = isConceptTab ? 'lexicon.md' : 'symbols.md'
    const csvFilename = isConceptTab ? 'lexicon.csv' : 'symbols.csv'
    const showProjectExpand = isProjectScope && !projectExpanded && totalTerms > PROJECT_PREVIEW_SIZE

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-normal text-foreground">术语册</h1>
                    <p className="mt-1 text-sm text-muted-foreground">项目概念术语、实现符号注解和源码证据。</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!exportMarkdown}
                        onClick={() => downloadExport(exportMarkdown, markdownFilename)}
                    >
                        <Download className="mr-2 h-4 w-4" />
                        MD
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!exportCSV}
                        onClick={() => downloadExport(exportCSV, csvFilename)}
                    >
                        <Download className="mr-2 h-4 w-4" />
                        CSV
                    </Button>
                </div>
            </div>

            {statusQuery.data ? (
                <ArtifactStatusBar runs={statusQuery.data.tracks} overall={statusQuery.data.overall_status} projectId={projectId} />
            ) : (
                <Skeleton className="h-28 w-full rounded-md" />
            )}

            <Tabs
                value={entryKind}
                onValueChange={(value) => {
                    setEntryKind(value as EntryKind)
                    setPage(1)
                    setDomain('')
                    setActiveScope('project')
                    setScopeRef('')
                    setProjectExpanded(false)
                }}
            >
                <TabsList>
                    <TabsTrigger value="concept">概念术语</TabsTrigger>
                    <TabsTrigger value="symbol">符号册</TabsTrigger>
                </TabsList>
            </Tabs>

            <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
                <aside className="space-y-3">
                    <ScopeTree
                        terms={scopeTreeTerms}
                        availableScopes={availableScopes}
                        activeScope={activeScope}
                        activeScopeTotal={scopeTreeTotal}
                        selectedScopeRef={scopeRef}
                        onScopeChange={(value) => {
                            setPage(1)
                            setActiveScope(value)
                            setScopeRef('')
                            setProjectExpanded(false)
                        }}
                        onSelect={(value) => { setPage(1); setScopeRef(value) }}
                    />
                </aside>

                <section className="min-w-0 space-y-3">
                    <div className="flex flex-col gap-2 rounded-md border border-border bg-background p-3 md:flex-row">
                        <div className="relative min-w-0 flex-1">
                            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                value={query}
                                onChange={(event) => { setPage(1); setQuery(event.target.value) }}
                                className="pl-9"
                                placeholder={isConceptTab ? '搜索 term、类型、定义、体现、别名' : '搜索符号、定义、路径'}
                            />
                        </div>
                        {isConceptTab ? (
                            <select
                                value={domain}
                                onChange={(event) => { setPage(1); setDomain(event.target.value) }}
                                className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                            >
                                <option value="">全部 domain</option>
                                {(lexiconQuery.data?.facets.domains || []).map((item) => (
                                    <option key={item} value={item}>{item}</option>
                                ))}
                            </select>
                        ) : null}
                    </div>

                    <div className="overflow-hidden rounded-md border border-border bg-background">
                        <div className="overflow-x-auto">
                            <table className={cn('w-full text-sm', isConceptTab ? 'min-w-[1320px]' : 'min-w-[920px]')}>
                                <thead className="bg-muted/60 text-xs text-muted-foreground">
                                    {isConceptTab ? (
                                        <tr>
                                            <th className="px-3 py-2 text-left font-medium">term</th>
                                            <th className="px-3 py-2 text-left font-medium">category</th>
                                            <th className="px-3 py-2 text-left font-medium">定义</th>
                                            <th className="px-3 py-2 text-left font-medium">本项目体现</th>
                                            <th className="px-3 py-2 text-left font-medium">别名</th>
                                            <th className="px-3 py-2 text-left font-medium">domain</th>
                                            <th className="px-3 py-2 text-left font-medium">scope</th>
                                            <th className="px-3 py-2 text-left font-medium">evidence</th>
                                        </tr>
                                    ) : (
                                        <tr>
                                            <th className="px-3 py-2 text-left font-medium">符号</th>
                                            <th className="px-3 py-2 text-left font-medium">scope_ref</th>
                                            <th className="px-3 py-2 text-left font-medium">定义</th>
                                            <th className="px-3 py-2 text-left font-medium">scope</th>
                                            <th className="px-3 py-2 text-left font-medium">evidence</th>
                                        </tr>
                                    )}
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {lexiconQuery.isLoading ? (
                                        Array.from({ length: 6 }).map((_, index) => (
                                            <tr key={index}>
                                                <td className="px-3 py-3" colSpan={isConceptTab ? 8 : 5}><Skeleton className="h-5 w-full" /></td>
                                            </tr>
                                        ))
                                    ) : terms.length === 0 ? (
                                        <tr>
                                            <td colSpan={isConceptTab ? 8 : 5} className="px-3 py-10 text-center text-sm text-muted-foreground">
                                                {isConceptTab ? '暂无术语' : '暂无符号'}
                                            </td>
                                        </tr>
                                    ) : (
                                        terms.map((term) => (
                                            <tr key={term.id} className="align-top hover:bg-muted/30">
                                                {isConceptTab ? (
                                                    <>
                                                        <td className="px-3 py-3 font-medium text-foreground">{term.term}</td>
                                                        <td className="px-3 py-3"><Badge variant="outline">{term.category || 'concept'}</Badge></td>
                                                        <td className="max-w-[300px] px-3 py-3 text-foreground">{term.definition}</td>
                                                        <td className="max-w-[420px] px-3 py-3 text-foreground">{term.usage || '-'}</td>
                                                        <td className="px-3 py-3 text-muted-foreground">{term.aliases.join(', ') || '-'}</td>
                                                        <td className="px-3 py-3"><Badge variant="secondary">{term.domain || 'default'}</Badge></td>
                                                        <td className="px-3 py-3 text-muted-foreground">
                                                            <div>{term.scope}</div>
                                                            <div className="max-w-[200px] truncate text-xs">{term.scope_ref}</div>
                                                        </td>
                                                        <td className="px-3 py-3"><EvidenceLinks term={term} projectId={projectId} /></td>
                                                    </>
                                                ) : (
                                                    <>
                                                        <td className="px-3 py-3 font-medium text-foreground">{term.term}</td>
                                                        <td className="max-w-[280px] px-3 py-3 text-muted-foreground">{term.scope_ref}</td>
                                                        <td className="max-w-[420px] px-3 py-3 text-foreground">{term.definition}</td>
                                                        <td className="px-3 py-3 text-muted-foreground">{term.scope}</td>
                                                        <td className="px-3 py-3"><EvidenceLinks term={term} projectId={projectId} /></td>
                                                    </>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>
                            {totalTerms} 条
                            {showProjectExpand ? `，已展示前 ${terms.length} 条` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                            {showProjectExpand ? (
                                <Button variant="outline" size="sm" onClick={() => { setPage(1); setProjectExpanded(true) }}>展开全部</Button>
                            ) : (
                                <>
                                    {isProjectScope && projectExpanded ? (
                                        <Button variant="outline" size="sm" onClick={() => { setPage(1); setProjectExpanded(false) }}>收起精华</Button>
                                    ) : null}
                                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>上一页</Button>
                                    <span className="tabular-nums">{page} / {totalPages}</span>
                                    <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>下一页</Button>
                                </>
                            )}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    )
}
