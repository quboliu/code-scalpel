'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { ChevronRight, LayoutTemplate, Search } from 'lucide-react'
import { api, type Template } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

interface TemplateListProps {
    kind: 'document' | 'diagram'
    basePath: string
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

    const stats = useMemo(() => {
        const kindTemplates = templates.filter((tmpl) => tmpl.kind === kind)
        return {
            total: kindTemplates.length,
            active: kindTemplates.filter((tmpl) => tmpl.status === 'active').length,
        }
    }, [templates, kind])

    if (templatesQuery.isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-48" />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-40" />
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
        <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
                <Card>
                    <CardContent className="p-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('templates.stats.total')}</p>
                        <p className="mt-2 text-2xl font-bold text-foreground">{stats.total}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('templates.stats.active')}</p>
                        <p className="mt-2 text-2xl font-bold text-foreground">{stats.active}</p>
                    </CardContent>
                </Card>
            </div>

            <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="text"
                    className="h-10 w-full rounded-md border border-input bg-background pl-10 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {filteredTemplates.map((template) => (
                        <TemplateCard key={template.id} template={template} locale={locale} basePath={basePath} />
                    ))}
                </div>
            )}
        </div>
    )
}

function TemplateCard({ template, locale, basePath }: { template: Template; locale: 'en' | 'zh'; basePath: string }) {
    return (
        <Link href={`${basePath}/${template.id}`}>
            <Card className="h-full transition hover:border-primary/30 hover:shadow-md">
                <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-base font-semibold text-foreground">{template.name}</p>
                            <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{template.summary || template.slug}</p>
                        </div>
                        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{template.engine}</Badge>
                        <Badge variant="outline">{template.visibility}</Badge>
                        <Badge variant={template.status === 'active' ? 'success' : template.status === 'archived' ? 'warning' : 'outline'}>
                            {template.status}
                        </Badge>
                    </div>

                    <Separator className="my-4" />

                    <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {template.category?.name || 'Uncategorized'}
                        </p>
                        <p className="mt-1.5 text-sm text-foreground">
                            Latest version: {template.latest_version_no} · Updated {formatDate(template.updated_at, locale)}
                        </p>
                    </div>
                </CardContent>
            </Card>
        </Link>
    )
}
