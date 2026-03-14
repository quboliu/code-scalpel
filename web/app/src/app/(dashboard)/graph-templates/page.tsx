'use client'

import { FormEvent, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useI18n } from '@/lib/i18n'
import { TemplateList } from '@/components/templates/template-list'

const initialCreateForm = {
    engine: 'mermaid' as 'markdown' | 'mermaid',
    category_id: '',
    name: '',
    slug: '',
    summary: '',
    tags: '',
    status: 'draft' as 'draft' | 'active' | 'archived',
    visibility: 'private' as 'private' | 'public',
}

export default function GraphTemplatesPage() {
    const { t } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [createForm, setCreateForm] = useState(initialCreateForm)
    const [createError, setCreateError] = useState('')

    const categoriesQuery = useQuery({
        queryKey: ['template-categories'],
        queryFn: () => api.templates.categories(),
    })

    const categories = categoriesQuery.data?.categories || []

    const visibleCategories = useMemo(() => {
        return categories.filter((category) => category.kind === 'diagram')
    }, [categories])

    const createMutation = useMutation({
        mutationFn: () =>
            api.templates.create({
                kind: 'diagram',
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
            router.push(`/graph-templates/${createdTemplate.id}`)
        },
        onError: (error) => {
            setCreateError(error instanceof Error ? error.message : t('templates.createError'))
        },
    })

    const handleCreate = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setCreateError('')
        createMutation.mutate()
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t('layout.graphTemplates')}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('templates.subtitle')}</p>
                </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_420px]">
                <TemplateList kind="diagram" basePath="/graph-templates" />

                <Card className="h-fit">
                    <CardHeader>
                        <CardTitle>{t('templates.createTitle')}</CardTitle>
                        <p className="text-sm text-muted-foreground">{t('templates.createDescription')}</p>
                    </CardHeader>
                    <CardContent>
                        <form className="space-y-4" onSubmit={handleCreate}>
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

                            <Input
                                label={t('templates.fields.name')}
                                value={createForm.name}
                                onChange={(event) =>
                                    setCreateForm((current) => ({ ...current, name: event.target.value }))
                                }
                                required
                            />

                            <Input
                                label={t('templates.fields.slug')}
                                value={createForm.slug}
                                onChange={(event) =>
                                    setCreateForm((current) => ({ ...current, slug: event.target.value }))
                                }
                                required
                            />

                            <Textarea
                                label={t('templates.fields.summary')}
                                className="min-h-[112px]"
                                value={createForm.summary}
                                onChange={(event) =>
                                    setCreateForm((current) => ({ ...current, summary: event.target.value }))
                                }
                            />

                            <Input
                                label={t('templates.fields.tags')}
                                value={createForm.tags}
                                onChange={(event) =>
                                    setCreateForm((current) => ({ ...current, tags: event.target.value }))
                                }
                                placeholder="architecture, diagram"
                            />

                            <div className="grid gap-4 sm:grid-cols-3">
                                <Select
                                    label={t('templates.fields.category')}
                                    value={createForm.category_id}
                                    onChange={(event) =>
                                        setCreateForm((current) => ({ ...current, category_id: event.target.value }))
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
