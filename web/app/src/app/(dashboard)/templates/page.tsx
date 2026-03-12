'use client'

import { FormEvent, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, LayoutTemplate, Plus, Search } from 'lucide-react'
import { api, type Template } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

type TemplateKindFilter = 'all' | 'document' | 'diagram'

const initialCreateForm = {
    kind: 'document' as 'document' | 'diagram',
    engine: 'markdown' as 'markdown' | 'mermaid',
    category_id: '',
    name: '',
    slug: '',
    summary: '',
    tags: '',
    status: 'draft' as 'draft' | 'active' | 'archived',
    visibility: 'private' as 'private' | 'public',
}

export default function TemplatesPage() {
    const { t, locale } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [kindFilter, setKindFilter] = useState<TemplateKindFilter>('all')
    const [createForm, setCreateForm] = useState(initialCreateForm)
    const [createError, setCreateError] = useState('')

    const templatesQuery = useQuery({
        queryKey: ['templates'],
        queryFn: () => api.templates.list({ page: 1, page_size: 100 }),
    })

    const categoriesQuery = useQuery({
        queryKey: ['template-categories'],
        queryFn: () => api.templates.categories(),
    })

    const createMutation = useMutation({
        mutationFn: () =>
            api.templates.create({
                kind: createForm.kind,
                engine: createForm.engine,
                category_id: createForm.category_id || undefined,
                name: createForm.name.trim(),
                slug: createForm.slug.trim(),
                summary: createForm.summary.trim() || undefined,
                tags: createForm.tags
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean),
                status: createForm.status,
                visibility: createForm.visibility,
            }),
        onSuccess: (createdTemplate) => {
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setCreateError('')
            setCreateForm(initialCreateForm)
            router.push(`/templates/${createdTemplate.id}`)
        },
        onError: (error) => {
            setCreateError(error instanceof Error ? error.message : t('templates.createError'))
        },
    })

    const templates = templatesQuery.data?.templates || []
    const categories = categoriesQuery.data?.categories || []

    const filteredTemplates = useMemo(() => {
        const lower = search.trim().toLowerCase()
        return templates.filter((template) => {
            const matchesKind = kindFilter === 'all' || template.kind === kindFilter
            const matchesSearch =
                !lower ||
                [template.name, template.slug, template.summary || '', template.tags.join(' ')]
                    .join(' ')
                    .toLowerCase()
                    .includes(lower)
            return matchesKind && matchesSearch
        })
    }, [templates, search, kindFilter])

    const stats = useMemo(() => {
        return {
            total: templates.length,
            document: templates.filter((template) => template.kind === 'document').length,
            diagram: templates.filter((template) => template.kind === 'diagram').length,
            active: templates.filter((template) => template.status === 'active').length,
        }
    }, [templates])

    const visibleCategories = useMemo(() => {
        return categories.filter((category) => category.kind === createForm.kind)
    }, [categories, createForm.kind])

    const handleCreate = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setCreateError('')
        createMutation.mutate()
    }

    if (templatesQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-20" />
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
        <div className="space-y-6 p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t('templates.title')}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('templates.subtitle')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant={kindFilter === 'all' ? 'primary' : 'outline'} size="sm" onClick={() => setKindFilter('all')}>
                        {t('templates.filters.all')}
                    </Button>
                    <Button variant={kindFilter === 'document' ? 'primary' : 'outline'} size="sm" onClick={() => setKindFilter('document')}>
                        {t('templates.kind.document')}
                    </Button>
                    <Button variant={kindFilter === 'diagram' ? 'primary' : 'outline'} size="sm" onClick={() => setKindFilter('diagram')}>
                        {t('templates.kind.diagram')}
                    </Button>
                </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('templates.stats.total'), value: stats.total },
                    { label: t('templates.stats.document'), value: stats.document },
                    { label: t('templates.stats.diagram'), value: stats.diagram },
                    { label: t('templates.stats.active'), value: stats.active },
                ].map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                            <p className="mt-2 text-2xl font-bold text-foreground">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_420px]">
                <div className="space-y-4">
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
                        <div className="grid gap-4 xl:grid-cols-2">
                            {filteredTemplates.map((template) => (
                                <TemplateCard key={template.id} template={template} locale={locale} />
                            ))}
                        </div>
                    )}
                </div>

                <Card className="h-fit">
                    <CardHeader>
                        <CardTitle>{t('templates.createTitle')}</CardTitle>
                        <p className="text-sm text-muted-foreground">{t('templates.createDescription')}</p>
                    </CardHeader>
                    <CardContent>
                        <form className="space-y-4" onSubmit={handleCreate}>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Select
                                    label={t('templates.fields.kind')}
                                    value={createForm.kind}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({
                                            ...current,
                                            kind: event.target.value as 'document' | 'diagram',
                                            engine: event.target.value === 'document' ? 'markdown' : 'mermaid',
                                            category_id: '',
                                        }))
                                    }
                                >
                                    <option value="document">{t('templates.kind.document')}</option>
                                    <option value="diagram">{t('templates.kind.diagram')}</option>
                                </Select>

                                <Select
                                    label={t('templates.fields.engine')}
                                    value={createForm.engine}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({
                                            ...current,
                                            engine: event.target.value as 'markdown' | 'mermaid',
                                        }))
                                    }
                                >
                                    <option value="markdown">{t('templates.engine.markdown')}</option>
                                    <option value="mermaid">{t('templates.engine.mermaid')}</option>
                                </Select>
                            </div>

                            <Input
                                label={t('templates.fields.name')}
                                value={createForm.name}
                                onChange={(event) =>
                                    setCreateForm((current) => ({
                                        ...current,
                                        name: event.target.value,
                                    }))
                                }
                                required
                            />

                            <Input
                                label={t('templates.fields.slug')}
                                value={createForm.slug}
                                onChange={(event) =>
                                    setCreateForm((current) => ({
                                        ...current,
                                        slug: event.target.value,
                                    }))
                                }
                                required
                            />

                            <Textarea
                                label={t('templates.fields.summary')}
                                className="min-h-[112px]"
                                value={createForm.summary}
                                onChange={(event) =>
                                    setCreateForm((current) => ({
                                        ...current,
                                        summary: event.target.value,
                                    }))
                                }
                            />

                            <Input
                                label={t('templates.fields.tags')}
                                value={createForm.tags}
                                onChange={(event) =>
                                    setCreateForm((current) => ({
                                        ...current,
                                        tags: event.target.value,
                                    }))
                                }
                                placeholder="module, architecture"
                            />

                            <div className="grid gap-4 sm:grid-cols-3">
                                <Select
                                    label={t('templates.fields.category')}
                                    value={createForm.category_id}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({
                                            ...current,
                                            category_id: event.target.value,
                                        }))
                                    }
                                >
                                    <option value="">{t('templates.categoryNone')}</option>
                                    {visibleCategories.map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {category.name}
                                        </option>
                                    ))}
                                </Select>

                                <Select
                                    label={t('templates.fields.visibility')}
                                    value={createForm.visibility}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({
                                            ...current,
                                            visibility: event.target.value as 'private' | 'public',
                                        }))
                                    }
                                >
                                    <option value="private">{t('templates.visibility.private')}</option>
                                    <option value="public">{t('templates.visibility.public')}</option>
                                </Select>

                                <Select
                                    label={t('templates.fields.status')}
                                    value={createForm.status}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({
                                            ...current,
                                            status: event.target.value as 'draft' | 'active' | 'archived',
                                        }))
                                    }
                                >
                                    <option value="draft">{t('templates.status.draft')}</option>
                                    <option value="active">{t('templates.status.active')}</option>
                                    <option value="archived">{t('templates.status.archived')}</option>
                                </Select>
                            </div>

                            {createError ? <p className="text-sm font-medium text-destructive">{createError}</p> : null}

                            <Button type="submit" className="w-full" isLoading={createMutation.isPending}>
                                <Plus className="mr-1.5 h-4 w-4" />
                                {t('templates.createSubmit')}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}

function TemplateCard({ template, locale }: { template: Template; locale: 'en' | 'zh' }) {
    return (
        <Link href={`/templates/${template.id}`}>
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
                        <Badge variant="secondary">{template.kind}</Badge>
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
