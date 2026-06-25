'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    BookOpenText,
    Download,
    ExternalLink,
    Search,
} from 'lucide-react'
import { api, type LexiconExportFile, type LexiconTerm } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { triggerBrowserDownload } from '../_components'

const PAGE_SIZE = 50
const PROJECT_PREVIEW_SIZE = 40
const PROJECT_EXPANDED_PAGE_SIZE = 200
type EntryKind = 'concept' | 'symbol'
type ScopeLevel = 'project' | 'module' | 'file'

function scopeLabel(value: ScopeLevel, zh: boolean) {
    const labels: Record<ScopeLevel, string> = {
        project: zh ? '项目级' : 'Project',
        module: zh ? '模块级' : 'Module',
        file: zh ? '文件级' : 'File',
    }
    return labels[value]
}

function ScopeTree({
    terms,
    availableScopes,
    activeScope,
    activeScopeTotal,
    selectedScopeRef,
    zh,
    onScopeChange,
    onSelect,
}: {
    terms: LexiconTerm[]
    availableScopes: string[]
    activeScope: ScopeLevel
    activeScopeTotal: number
    selectedScopeRef: string
    zh: boolean
    onScopeChange: (scope: ScopeLevel) => void
    onSelect: (scopeRef: string) => void
}) {
    const scopeLevels: Array<{ value: ScopeLevel; label: string; description: string }> = [
        { value: 'project', label: scopeLabel('project', zh), description: zh ? '全局术语' : 'Global terms' },
        { value: 'module', label: scopeLabel('module', zh), description: zh ? '按模块' : 'By module' },
        { value: 'file', label: scopeLabel('file', zh), description: zh ? '按文件' : 'By file' },
    ]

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

    const allLabel = activeScope === 'project'
        ? (zh ? '项目级术语' : 'Project terms')
        : (zh ? `全部${scopeLabel(activeScope, zh)}` : `All ${scopeLabel(activeScope, zh)}`)

    return (
        <div className="rounded-xl border border-black/[0.07] bg-white p-2 shadow-sm">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 p-1">
                {scopeLevels.map((scope) => {
                    const isAvailable = availableScopes.length === 0 || availableScopes.includes(scope.value)
                    return (
                        <button
                            key={scope.value}
                            type="button"
                            onClick={() => onScopeChange(scope.value)}
                            className={cn(
                                'min-w-0 rounded-md px-2 py-2 text-center text-xs transition-colors',
                                activeScope === scope.value
                                    ? 'bg-black font-medium text-white shadow-sm'
                                    : 'text-neutral-500 hover:bg-white hover:text-neutral-950',
                                !isAvailable && 'opacity-60'
                            )}
                        >
                            <span className="block truncate">{scope.label}</span>
                            <span className={cn('mt-0.5 block truncate text-[10px] font-normal', activeScope === scope.value ? 'text-white/70' : 'text-neutral-400')}>
                                {scope.description}
                            </span>
                        </button>
                    )
                })}
            </div>
            <button
                type="button"
                onClick={() => onSelect('')}
                className={cn(
                    'mt-2 flex h-8 w-full items-center justify-between rounded-md px-3 text-left text-[13px] transition-colors',
                    selectedScopeRef === '' ? 'bg-neutral-100 font-medium text-neutral-950' : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                )}
            >
                <span>{allLabel}</span>
                <span className="text-xs tabular-nums text-neutral-400">{activeScopeTotal}</span>
            </button>
            {activeScope !== 'project' ? (
                <div className="mt-2 max-h-[420px] overflow-auto border-t border-black/[0.06] pt-2">
                    {groups.map(([scopeRef, count]) => (
                        <button
                            key={scopeRef}
                            type="button"
                            onClick={() => onSelect(scopeRef)}
                            className={cn(
                                'flex h-8 w-full items-center justify-between gap-3 rounded-md px-3 text-left text-[13px] transition-colors',
                                selectedScopeRef === scopeRef
                                    ? 'bg-neutral-100 font-medium text-neutral-950'
                                    : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                            )}
                        >
                            <span className="min-w-0 truncate">{scopeRef}</span>
                            <span className="shrink-0 text-xs tabular-nums text-neutral-400">{count}</span>
                        </button>
                    ))}
                    {groups.length === 0 ? (
                        <div className="px-3 py-6 text-center text-xs text-neutral-500">
                            {zh ? `暂无${scopeLabel(activeScope, zh)}分组` : `No ${scopeLabel(activeScope, zh).toLowerCase()} groups`}
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    )
}

function EvidenceLinks({ term, projectId, emptyLabel }: { term: LexiconTerm; projectId: string; emptyLabel: string }) {
    const evidence = term.evidence.filter((item) => item.file)
    if (evidence.length === 0) return <span className="text-neutral-400">{emptyLabel}</span>
    return (
        <div className="flex flex-wrap gap-1.5">
            {evidence.slice(0, 3).map((item, index) => {
                const href = `/codesets/${projectId}/files?path=${encodeURIComponent(item.file || '')}${item.start_line ? `&line=${item.start_line}` : ''}`
                return (
                    <Link
                        key={`${item.file}-${item.start_line}-${index}`}
                        href={href}
                        className="inline-flex max-w-[220px] items-center gap-1 rounded-full border border-black/[0.08] bg-neutral-50 px-2 py-1 text-xs text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
                    >
                        <ExternalLink className="h-3 w-3 shrink-0 text-neutral-400" />
                        <span className="truncate">{item.file}{item.start_line ? `:${item.start_line}` : ''}</span>
                    </Link>
                )
            })}
        </div>
    )
}

export default function CodesetLexiconPage() {
    const { locale } = useI18n()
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
    const zh = locale === 'zh'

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
    const emptyMark = '-'

    const labels = {
        title: zh ? '术语册' : 'Lexicon',
        description: zh ? '项目概念术语、实现符号注解和源码证据。' : 'Project concepts, implementation symbol notes, and source evidence.',
        concepts: zh ? '概念术语' : 'Concepts',
        symbols: zh ? '符号册' : 'Symbols',
        searchPlaceholder: isConceptTab ? (zh ? '搜索 term、类型、定义、体现、别名' : 'Search term, type, definition, usage, aliases') : (zh ? '搜索符号、定义、路径' : 'Search symbols, definitions, paths'),
        allDomain: zh ? '全部 domain' : 'All domains',
        term: 'term',
        category: 'category',
        definition: zh ? '定义' : 'Definition',
        usage: zh ? '本项目体现' : 'Project usage',
        aliases: zh ? '别名' : 'Aliases',
        domain: 'domain',
        scope: 'scope',
        evidence: 'evidence',
        symbol: zh ? '符号' : 'Symbol',
        noTerms: isConceptTab ? (zh ? '暂无术语' : 'No terms yet') : (zh ? '暂无符号' : 'No symbols yet'),
        totalSuffix: zh ? '条' : 'items',
        shownPrefix: zh ? '已展示前' : 'showing first',
        expandAll: zh ? '展开全部' : 'Expand all',
        collapsePreview: zh ? '收起精华' : 'Collapse preview',
        prev: zh ? '上一页' : 'Prev',
        next: zh ? '下一页' : 'Next',
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title={labels.title}
                count={`${totalTerms.toLocaleString()} ${labels.totalSuffix}`}
                description={labels.description}
                action={
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 rounded-full border-black/[0.08] bg-white px-3.5"
                            disabled={!exportMarkdown}
                            onClick={() => downloadExport(exportMarkdown, markdownFilename)}
                        >
                            <Download className="h-4 w-4" />
                            MD
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 rounded-full border-black/[0.08] bg-white px-3.5"
                            disabled={!exportCSV}
                            onClick={() => downloadExport(exportCSV, csvFilename)}
                        >
                            <Download className="h-4 w-4" />
                            CSV
                        </Button>
                    </div>
                }
            />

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
                <TabsList className="h-9 rounded-full bg-neutral-100 p-1">
                    <TabsTrigger value="concept" className="rounded-full px-3 text-xs data-[state=active]:bg-black data-[state=active]:text-white">
                        {labels.concepts}
                    </TabsTrigger>
                    <TabsTrigger value="symbol" className="rounded-full px-3 text-xs data-[state=active]:bg-black data-[state=active]:text-white">
                        {labels.symbols}
                    </TabsTrigger>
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
                        zh={zh}
                        onScopeChange={(value) => {
                            setPage(1)
                            setActiveScope(value)
                            setScopeRef('')
                            setProjectExpanded(false)
                        }}
                        onSelect={(value) => {
                            setPage(1)
                            setScopeRef(value)
                        }}
                    />
                </aside>

                <section className="min-w-0 space-y-3">
                    <div className="flex flex-col gap-2 rounded-xl border border-black/[0.07] bg-white p-3 shadow-sm md:flex-row">
                        <div className="relative min-w-0 flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                            <Input
                                value={query}
                                onChange={(event) => {
                                    setPage(1)
                                    setQuery(event.target.value)
                                }}
                                className="h-9 rounded-full border-black/[0.08] bg-neutral-50/70 pl-9 text-[13px] focus-visible:ring-black/[0.08]"
                                placeholder={labels.searchPlaceholder}
                            />
                        </div>
                        {isConceptTab ? (
                            <select
                                value={domain}
                                onChange={(event) => {
                                    setPage(1)
                                    setDomain(event.target.value)
                                }}
                                className="h-9 rounded-full border border-black/[0.08] bg-white px-3 text-[13px] text-neutral-700 outline-none transition-colors hover:bg-neutral-50 focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                            >
                                <option value="">{labels.allDomain}</option>
                                {(lexiconQuery.data?.facets.domains || []).map((item) => (
                                    <option key={item} value={item}>{item}</option>
                                ))}
                            </select>
                        ) : null}
                    </div>

                    <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className={cn('w-full text-sm', isConceptTab ? 'min-w-[1320px]' : 'min-w-[920px]')}>
                                <thead className="bg-neutral-50 text-xs text-neutral-500">
                                    {isConceptTab ? (
                                        <tr className="border-b border-black/[0.06]">
                                            <th className="px-3 py-2 text-left font-medium">{labels.term}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.category}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.definition}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.usage}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.aliases}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.domain}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.scope}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.evidence}</th>
                                        </tr>
                                    ) : (
                                        <tr className="border-b border-black/[0.06]">
                                            <th className="px-3 py-2 text-left font-medium">{labels.symbol}</th>
                                            <th className="px-3 py-2 text-left font-medium">scope_ref</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.definition}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.scope}</th>
                                            <th className="px-3 py-2 text-left font-medium">{labels.evidence}</th>
                                        </tr>
                                    )}
                                </thead>
                                <tbody className="divide-y divide-black/[0.06]">
                                    {lexiconQuery.isLoading ? (
                                        Array.from({ length: 6 }).map((_, index) => (
                                            <tr key={index}>
                                                <td className="px-3 py-3" colSpan={isConceptTab ? 8 : 5}><Skeleton className="h-5 w-full" /></td>
                                            </tr>
                                        ))
                                    ) : terms.length === 0 ? (
                                        <tr>
                                            <td colSpan={isConceptTab ? 8 : 5} className="px-3 py-6">
                                                <EmptyState
                                                    className="py-10"
                                                    icon={<BookOpenText className="h-9 w-9" />}
                                                    title={labels.noTerms}
                                                />
                                            </td>
                                        </tr>
                                    ) : (
                                        terms.map((term) => (
                                            <tr key={term.id} className="align-top hover:bg-neutral-50/70">
                                                {isConceptTab ? (
                                                    <>
                                                        <td className="px-3 py-3 font-medium text-neutral-950">{term.term}</td>
                                                        <td className="px-3 py-3"><Tag label={term.category || 'concept'} variant="neutral" /></td>
                                                        <td className="max-w-[300px] px-3 py-3 text-neutral-700">{term.definition}</td>
                                                        <td className="max-w-[420px] px-3 py-3 text-neutral-700">{term.usage || emptyMark}</td>
                                                        <td className="px-3 py-3 text-neutral-500">{term.aliases.join(', ') || emptyMark}</td>
                                                        <td className="px-3 py-3"><Tag label={term.domain || 'default'} variant="neutral" /></td>
                                                        <td className="px-3 py-3 text-neutral-500">
                                                            <div>{term.scope}</div>
                                                            <div className="max-w-[200px] truncate text-xs">{term.scope_ref}</div>
                                                        </td>
                                                        <td className="px-3 py-3"><EvidenceLinks term={term} projectId={projectId} emptyLabel={emptyMark} /></td>
                                                    </>
                                                ) : (
                                                    <>
                                                        <td className="px-3 py-3 font-medium text-neutral-950">{term.term}</td>
                                                        <td className="max-w-[280px] px-3 py-3 text-neutral-500">{term.scope_ref}</td>
                                                        <td className="max-w-[420px] px-3 py-3 text-neutral-700">{term.definition}</td>
                                                        <td className="px-3 py-3 text-neutral-500">{term.scope}</td>
                                                        <td className="px-3 py-3"><EvidenceLinks term={term} projectId={projectId} emptyLabel={emptyMark} /></td>
                                                    </>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500">
                        <span>
                            {totalTerms.toLocaleString()} {labels.totalSuffix}
                            {showProjectExpand ? `, ${labels.shownPrefix} ${terms.length.toLocaleString()} ${labels.totalSuffix}` : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            {showProjectExpand ? (
                                <Button variant="outline" size="sm" className="rounded-full border-black/[0.08] bg-white" onClick={() => { setPage(1); setProjectExpanded(true) }}>{labels.expandAll}</Button>
                            ) : (
                                <>
                                    {isProjectScope && projectExpanded ? (
                                        <Button variant="outline" size="sm" className="rounded-full border-black/[0.08] bg-white" onClick={() => { setPage(1); setProjectExpanded(false) }}>{labels.collapsePreview}</Button>
                                    ) : null}
                                    <Button variant="outline" size="sm" className="rounded-full border-black/[0.08] bg-white" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>{labels.prev}</Button>
                                    <span className="text-xs tabular-nums">{page} / {totalPages}</span>
                                    <Button variant="outline" size="sm" className="rounded-full border-black/[0.08] bg-white" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>{labels.next}</Button>
                                </>
                            )}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    )
}
