'use client'

import { FormEvent, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/lib/i18n'
import { TemplateList } from '@/components/templates/template-list'

function slugify(name: string): string {
    return name
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '')
}

export default function DocTemplatesPage() {
    const { t } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()

    const [showCreate, setShowCreate] = useState(false)
    const [name, setName] = useState('')
    const [engine, setEngine] = useState<'markdown' | 'mermaid'>('markdown')
    const [createError, setCreateError] = useState('')

    const createMutation = useMutation({
        mutationFn: () =>
            api.templates.create({
                kind: 'document',
                engine,
                name: name.trim(),
                slug: slugify(name),
                tags: [],
                status: 'draft',
                visibility: 'private',
            }),
        onSuccess: (createdTemplate) => {
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setCreateError('')
            setName('')
            setEngine('markdown')
            setShowCreate(false)
            router.push(`/doc-templates/${createdTemplate.id}`)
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
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                        {t('layout.docTemplates')}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('templates.subtitle')}</p>
                </div>
                {!showCreate && (
                    <Button onClick={() => setShowCreate(true)}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        {t('templates.createTitle')}
                    </Button>
                )}
            </div>

            {showCreate && (
                <div className="mb-4 rounded-xl border bg-card p-4">
                    <form className="flex items-end gap-3" onSubmit={handleCreate}>
                        <Input
                            label={t('templates.fields.name')}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            required
                        />
                        <Select
                            label={t('templates.fields.engine')}
                            value={engine}
                            onChange={(event) =>
                                setEngine(event.target.value as 'markdown' | 'mermaid')
                            }
                        >
                            <option value="markdown">{t('templates.engine.markdown')}</option>
                            <option value="mermaid">{t('templates.engine.mermaid')}</option>
                        </Select>
                        <Button type="submit" isLoading={createMutation.isPending}>
                            {t('templates.createSubmit')}
                        </Button>
                        <Button
                            variant="ghost"
                            onClick={() => {
                                setShowCreate(false)
                                setCreateError('')
                            }}
                        >
                            {t('common.cancel')}
                        </Button>
                    </form>
                    {createError ? (
                        <p className="mt-2 text-sm font-medium text-destructive">{createError}</p>
                    ) : null}
                </div>
            )}

            <TemplateList kind="document" basePath="/doc-templates" />
        </div>
    )
}
