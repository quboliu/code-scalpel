'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { FolderPlus, LayoutTemplate, Search, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Project, type Template } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, ALL_ENGINES, type GraphEngine } from '@/components/graph-renderer'

interface TemplateListProps {
    kind: 'document' | 'diagram'
    basePath: string
}

const STATUS_DOT: Record<string, string> = {
    active: 'bg-green-500',
    draft: 'bg-gray-400',
    archived: 'bg-orange-400',
}

export function TemplateList({ kind, basePath }: TemplateListProps) {
    const { t, locale } = useI18n()
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [engineFilter, setEngineFilter] = useState<GraphEngine | null>(null)
    const [targetCodeset, setTargetCodeset] = useState('')

    // Fetch codesets for "add to workspace" feature
    const projectsQuery = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })
    const projects = projectsQuery.data?.projects || []

    const bindMutation = useMutation({
        mutationFn: ({ projectId, templateId }: { projectId: string; templateId: string }) =>
            api.workspace.bindTemplate(projectId, templateId),
        onSuccess: () => {
            toast.success('已添加到工作台')
            queryClient.invalidateQueries({ queryKey: ['workspace-bindings'] })
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : '添加失败')
        },
    })

    const templatesQuery = useQuery({
        queryKey: ['templates'],
        queryFn: () => api.templates.list({ page: 1, page_size: 100 }),
    })

    const templates = templatesQuery.data?.templates || []

    const filteredTemplates = useMemo(() => {
        let filtered = templates.filter((tmpl) => tmpl.kind === kind)

        // Engine filter
        if (engineFilter) {
            filtered = filtered.filter((tmpl) => tmpl.engine === engineFilter)
        }

        // Text search
        const lower = search.trim().toLowerCase()
        if (lower) {
            filtered = filtered.filter((template) =>
                [template.name, template.slug, template.summary || '', template.tags.join(' ')]
                    .join(' ')
                    .toLowerCase()
                    .includes(lower)
            )
        }

        return filtered
    }, [templates, search, kind, engineFilter])

    // Count templates per engine (for badge counts)
    const engineCounts = useMemo(() => {
        const kindTemplates = templates.filter((tmpl) => tmpl.kind === kind)
        const counts: Record<string, number> = {}
        for (const eng of ALL_ENGINES) {
            counts[eng] = kindTemplates.filter((t) => t.engine === eng).length
        }
        counts['all'] = kindTemplates.length
        return counts
    }, [templates, kind])

    if (templatesQuery.isLoading) {
        return (
            <div className="space-y-4">
                <div className="flex gap-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} className="h-8 w-24 rounded-full" />
                    ))}
                </div>
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-[280px] rounded-xl" />
                    ))}
                </div>
            </div>
        )
    }

    if (templatesQuery.error) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                {t('templates.loadError')}
            </div>
        )
    }

    return (
        <div className="space-y-4">
            {/* Filter bar: engine tags + search */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {/* Engine filter tags */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    {/* "All" tag */}
                    <button
                        onClick={() => setEngineFilter(null)}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                            engineFilter === null
                                ? 'border-foreground/20 bg-foreground text-background shadow-sm'
                                : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
                        }`}
                    >
                        All
                        <span className="rounded-full bg-white/20 px-1.5 py-0 text-[10px]">{engineCounts['all']}</span>
                    </button>

                    {/* Per-engine tags */}
                    {ALL_ENGINES.map((eng) => {
                        const meta = ENGINE_META[eng]
                        const count = engineCounts[eng] || 0
                        if (count === 0) return null
                        const isActive = engineFilter === eng

                        return (
                            <button
                                key={eng}
                                onClick={() => setEngineFilter(isActive ? null : eng)}
                                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                                    isActive
                                        ? `${meta.pillBg} ${meta.pillText} shadow-sm`
                                        : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
                                }`}
                            >
                                <span className="text-sm leading-none">{meta.icon}</span>
                                {meta.label}
                                <span className={`rounded-full px-1.5 py-0 text-[10px] ${isActive ? 'bg-white/60' : 'bg-muted'}`}>
                                    {count}
                                </span>
                            </button>
                        )
                    })}
                </div>

                {/* Codeset selector for "add to workspace" */}
                {kind === 'diagram' && projects.length > 0 && (
                    <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5">
                        <FolderPlus className="h-4 w-4 text-primary" />
                        <span className="text-[12px] font-medium text-primary whitespace-nowrap">添加到</span>
                        <select
                            className="h-7 rounded-md border border-primary/20 bg-background px-2 text-[12px] font-medium text-foreground outline-none focus:ring-1 focus:ring-primary/40"
                            value={targetCodeset}
                            onChange={(e) => setTargetCodeset(e.target.value)}
                        >
                            <option value="">选择 Codeset…</option>
                            {projects.map((p: Project) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                    </div>
                )}

                {/* Search */}
                <div className="relative flex-1 sm:max-w-xs">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <input
                        type="text"
                        className="flex h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground placeholder:text-muted-foreground/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/30 transition-colors"
                        placeholder={t('templates.searchPlaceholder')}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>
            </div>

            {/* Grid */}
            {filteredTemplates.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="py-14 text-center">
                        <LayoutTemplate className="mx-auto h-10 w-10 text-muted-foreground/40" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">{t('templates.emptyTitle')}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{t('templates.emptyDescription')}</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredTemplates.map((template) => (
                        <TemplateCard
                            key={template.id}
                            template={template}
                            locale={locale}
                            basePath={basePath}
                            targetCodeset={targetCodeset}
                            onAddToWorkspace={(templateId) => {
                                if (targetCodeset) bindMutation.mutate({ projectId: targetCodeset, templateId })
                            }}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function TemplateCard({ template, locale, basePath, targetCodeset, onAddToWorkspace }: {
    template: Template; locale: 'en' | 'zh'; basePath: string
    targetCodeset?: string; onAddToWorkspace?: (templateId: string) => void
}) {
    const engineKey = template.engine as GraphEngine
    const meta = ENGINE_META[engineKey] || ENGINE_META.mermaid
    const statusDot = STATUS_DOT[template.status] || STATUS_DOT.draft
    const isDiagram = template.kind === 'diagram'

    const previewBody = template.default_version?.template_body || template.latest_version?.template_body || ''

    return (
        <Link href={`${basePath}/${template.id}`} className="group block">
            <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 group-hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] group-hover:-translate-y-1 group-hover:border-border/90">
                {/* Preview area */}
                {isDiagram && previewBody ? (
                    <div className="relative h-[140px] overflow-hidden border-b border-border/30 bg-gray-50/50">
                        <div className="pointer-events-none h-full w-full origin-top-left scale-[0.55]">
                            <GraphRenderer
                                engine={engineKey}
                                source={previewBody}
                                className="h-[260px] border-0 rounded-none"
                            />
                        </div>
                        <div className="absolute top-2 right-2 z-20">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm ${meta.color}`}>
                                {meta.icon} {meta.label}
                            </span>
                        </div>
                    </div>
                ) : isDiagram ? (
                    <div className={`relative flex h-[100px] items-center justify-center bg-gradient-to-br ${meta.gradient}`}>
                        <span className="text-3xl font-black text-white/90 drop-shadow-sm">{meta.icon} {meta.label}</span>
                    </div>
                ) : (
                    <div className={`h-1.5 w-full bg-gradient-to-r ${meta.gradient}`} />
                )}

                {/* Content */}
                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                            {template.name}
                        </p>
                        {template.visibility === 'system' && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                <Sparkles className="h-2.5 w-2.5" />
                                built-in
                            </span>
                        )}
                    </div>

                    <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                        {template.summary || template.slug}
                    </p>

                    {/* Tags + status */}
                    <div className="mt-3 flex items-center gap-1.5 flex-wrap pt-2 border-t border-border/30">
                        {template.tags.slice(0, 3).map((tag) => (
                            <span
                                key={tag}
                                className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                            >
                                {tag}
                            </span>
                        ))}
                        {template.tags.length > 3 && (
                            <span className="text-[10px] text-muted-foreground">+{template.tags.length - 3}</span>
                        )}
                        <span className="ml-auto flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${statusDot}`} />
                            <span className="text-[10px] text-muted-foreground">{template.status}</span>
                        </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                        <p className="text-[11px] text-muted-foreground/50">
                            v{template.latest_version_no} &middot; {formatDate(template.updated_at, locale)}
                        </p>
                        {targetCodeset && onAddToWorkspace && (
                            <button
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAddToWorkspace(template.id) }}
                                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                            >
                                <FolderPlus className="h-3 w-3" />
                                添加
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Link>
    )
}
