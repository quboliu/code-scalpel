'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { FileText, GitBranch, LayoutTemplate, Search, Sparkles } from 'lucide-react'
import { api, type Template } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

interface TemplateListProps {
    kind: 'document' | 'diagram'
    basePath: string
}

const ENGINE_ACCENT: Record<string, string> = {
    markdown: 'bg-blue-500',
    mermaid: 'bg-purple-500',
}

const STATUS_DOT: Record<string, string> = {
    active: 'bg-green-500',
    draft: 'bg-gray-400',
    archived: 'bg-orange-400',
}

export function TemplateList({ kind, basePath }: TemplateListProps) {
    const { t, locale } = useI18n()
    const [search, setSearch] = useState('')

    const templatesQuery = useQuery({
        queryKey: ['templates'],
        queryFn: () => api.templates.list({ page: 1, page_size: 100 }),
    })

    const templates = templatesQuery.data?.templates || []

    const filteredTemplates = useMemo(() => {
        const kindFiltered = templates.filter((tmpl) => tmpl.kind === kind)
        const lower = search.trim().toLowerCase()
        if (!lower) return kindFiltered
        return kindFiltered.filter((template) =>
            [template.name, template.slug, template.summary || '', template.tags.join(' ')]
                .join(' ')
                .toLowerCase()
                .includes(lower)
        )
    }, [templates, search, kind])

    if (templatesQuery.isLoading) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-8 w-64" />
                <div className="grid gap-3 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-44 rounded-lg" />
                    ))}
                </div>
            </div>
        )
    }

    if (templatesQuery.error) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('templates.loadError')}
            </div>
        )
    }

    return (
        <div className="space-y-3">
            {/* Compact search bar */}
            <div className="relative max-w-sm">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="text"
                    className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
                    placeholder={t('templates.searchPlaceholder')}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                />
            </div>

            {filteredTemplates.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="py-14 text-center">
                        <LayoutTemplate className="mx-auto h-10 w-10 text-muted-foreground" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">{t('templates.emptyTitle')}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{t('templates.emptyDescription')}</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-3 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                    {filteredTemplates.map((template) => (
                        <TemplateCard key={template.id} template={template} locale={locale} basePath={basePath} />
                    ))}
                </div>
            )}
        </div>
    )
}

function TemplateCard({ template, locale, basePath }: { template: Template; locale: 'en' | 'zh'; basePath: string }) {
    const EngineIcon = template.engine === 'mermaid' ? GitBranch : FileText
    const accentColor = ENGINE_ACCENT[template.engine] || ENGINE_ACCENT.markdown
    const statusDot = STATUS_DOT[template.status] || STATUS_DOT.draft

    return (
        <Link href={`${basePath}/${template.id}`} className="group block">
            <div className="relative h-full overflow-hidden rounded-lg border border-border bg-card transition-all duration-150 group-hover:-translate-y-px group-hover:shadow-md">
                {/* Colored accent strip */}
                <div className={`h-1 w-full ${accentColor}`} />

                <div className="flex flex-col gap-2.5 p-4">
                    {/* Header: icon + name + badges */}
                    <div className="flex items-start gap-2.5">
                        <EngineIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-semibold text-foreground">{template.name}</p>
                                {template.visibility === 'system' && (
                                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
                                        <Sparkles className="h-2.5 w-2.5" />
                                        built-in
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Summary */}
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {template.summary || template.slug}
                    </p>

                    {/* Tags + status */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {template.tags.slice(0, 4).map((tag) => (
                            <span
                                key={tag}
                                className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                            >
                                {tag}
                            </span>
                        ))}
                        {template.tags.length > 4 && (
                            <span className="text-[10px] text-muted-foreground">+{template.tags.length - 4}</span>
                        )}
                        <span className="ml-auto flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${statusDot}`} />
                            <span className="text-[10px] text-muted-foreground">{template.status}</span>
                        </span>
                    </div>

                    {/* Footer */}
                    <p className="text-[11px] text-muted-foreground/70">
                        v{template.latest_version_no} &middot; Updated {formatDate(template.updated_at, locale)}
                    </p>
                </div>
            </div>
        </Link>
    )
}
