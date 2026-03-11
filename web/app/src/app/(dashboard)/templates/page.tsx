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
            <div className="flex flex-1 items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    if (templatesQuery.error) {
        return (
            <div className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
                {t('templates.loadError')}
            </div>
        )
    }

    return (
        <div className="app-page gap-4">
            <section className="app-hero-panel p-6 sm:p-7">
                <div className="app-page-header">
                    <div>
                        <p className="app-kicker">{t('templates.kicker')}</p>
                        <h1 className="app-title mt-2">{t('templates.title')}</h1>
                        <p className="app-subtitle mt-2 max-w-3xl">{t('templates.subtitle')}</p>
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

                <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    {[
                        { label: t('templates.stats.total'), value: stats.total },
                        { label: t('templates.stats.document'), value: stats.document },
                        { label: t('templates.stats.diagram'), value: stats.diagram },
                        { label: t('templates.stats.active'), value: stats.active },
                    ].map((item) => (
                        <div key={item.label} className="app-stat-tile">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                            <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">{item.value}</p>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_420px]">
                <section className="space-y-4">
                    <div className="rounded-[28px] border border-[rgba(148,121,92,0.18)] bg-white/76 p-3 shadow-[0_16px_30px_rgba(21,33,42,0.05)]">
                        <label className="flex items-center gap-2 rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.86)] px-4 py-3">
                            <Search className="h-4 w-4 text-slate-500" />
                            <input
                                type="text"
                                className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                                placeholder={t('templates.searchPlaceholder')}
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                            />
                        </label>
                    </div>

                    {filteredTemplates.length === 0 ? (
                        <Card className="border-dashed border-[rgba(148,121,92,0.28)] bg-[rgba(255,255,255,0.52)]">
                            <CardContent className="py-14 text-center">
                                <LayoutTemplate className="mx-auto h-10 w-10 text-slate-400" />
                                <h2 className="mt-3 text-lg font-bold text-slate-900">{t('templates.emptyTitle')}</h2>
                                <p className="mt-1 text-sm text-slate-600">{t('templates.emptyDescription')}</p>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="grid gap-4 xl:grid-cols-2">
                            {filteredTemplates.map((template) => (
                                <TemplateCard key={template.id} template={template} locale={locale} />
                            ))}
                        </div>
                    )}
                </section>

                <Card className="h-fit">
                    <CardHeader>
                        <CardTitle>{t('templates.createTitle')}</CardTitle>
                        <p className="text-sm leading-6 text-slate-600">{t('templates.createDescription')}</p>
                    </CardHeader>
                    <CardContent>
                        <form className="space-y-4" onSubmit={handleCreate}>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label>
                                    <span className="app-field-label">{t('templates.fields.kind')}</span>
                                    <select
                                        className="app-input-base h-12"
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
                                    </select>
                                </label>

                                <label>
                                    <span className="app-field-label">{t('templates.fields.engine')}</span>
                                    <select
                                        className="app-input-base h-12"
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
                                    </select>
                                </label>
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

                            <label>
                                <span className="app-field-label">{t('templates.fields.summary')}</span>
                                <textarea
                                    className="app-input-base min-h-[112px]"
                                    value={createForm.summary}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({
                                            ...current,
                                            summary: event.target.value,
                                        }))
                                    }
                                />
                            </label>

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
                                <label>
                                    <span className="app-field-label">{t('templates.fields.category')}</span>
                                    <select
                                        className="app-input-base h-12"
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
                                    </select>
                                </label>

                                <label>
                                    <span className="app-field-label">{t('templates.fields.visibility')}</span>
                                    <select
                                        className="app-input-base h-12"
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
                                    </select>
                                </label>

                                <label>
                                    <span className="app-field-label">{t('templates.fields.status')}</span>
                                    <select
                                        className="app-input-base h-12"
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
                                    </select>
                                </label>
                            </div>

                            {createError ? <p className="text-sm font-semibold text-red-700">{createError}</p> : null}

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
            <Card className="h-full transition hover:-translate-y-0.5 hover:border-[rgba(157,99,40,0.34)] hover:shadow-[0_18px_34px_rgba(21,33,42,0.1)]">
                <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-lg font-bold tracking-[-0.03em] text-slate-900">{template.name}</p>
                            <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{template.summary || template.slug}</p>
                        </div>
                        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
                        <span className="app-badge">{template.kind}</span>
                        <span className="app-badge">{template.engine}</span>
                        <span className="app-badge">{template.visibility}</span>
                        <span className="app-badge">{template.status}</span>
                    </div>

                    <div className="mt-5 rounded-[20px] bg-[rgba(243,229,211,0.3)] px-3.5 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                            {template.category?.name || 'Uncategorized'}
                        </p>
                        <p className="mt-2 text-sm text-slate-700">
                            Latest version: {template.latest_version_no} · Updated {formatDate(template.updated_at, locale)}
                        </p>
                    </div>
                </CardContent>
            </Card>
        </Link>
    )
}
