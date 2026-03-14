'use client'

import { FormEvent, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/lib/i18n'
import { TemplateList } from '@/components/templates/template-list'

function slugify(text: string): string {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '')
}

export default function GraphTemplatesPage() {
    const { t } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()

    const [showForm, setShowForm] = useState(false)
    const [name, setName] = useState('')
    const [engine, setEngine] = useState<'markdown' | 'mermaid'>('mermaid')
    const [createError, setCreateError] = useState('')

    const slug = slugify(name)

    const createMutation = useMutation({
        mutationFn: () =>
            api.templates.create({
                kind: 'diagram',
                engine,
                name: name.trim(),
                slug,
                tags: [],
                status: 'draft',
                visibility: 'private',
            }),
        onSuccess: (createdTemplate) => {
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setCreateError('')
            setName('')
            setEngine('mermaid')
            setShowForm(false)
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
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                    {t('layout.graphTemplates')}
                </h1>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowForm((prev) => !prev)}
                >
                    {showForm ? (
                        <ChevronUp className="mr-1.5 h-4 w-4" />
                    ) : (
                        <Plus className="mr-1.5 h-4 w-4" />
                    )}
                    {t('templates.createSubmit')}
                </Button>
            </div>

            {showForm && (
                <form
                    className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4"
                    onSubmit={handleCreate}
                >
                    <div className="min-w-[200px] flex-1">
                        <Input
                            label={t('templates.fields.name')}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="e.g. Call Graph"
                            required
                        />
                        {slug && (
                            <p className="mt-1 text-xs text-muted-foreground">
                                slug: <span className="font-mono">{slug}</span>
                            </p>
                        )}
                    </div>

                    <div className="w-[160px]">
                        <Select
                            label={t('templates.fields.engine')}
                            value={engine}
                            onChange={(event) =>
                                setEngine(event.target.value as 'markdown' | 'mermaid')
                            }
                        >
                            <option value="mermaid">{t('templates.engine.mermaid')}</option>
                            <option value="markdown">{t('templates.engine.markdown')}</option>
                        </Select>
                    </div>

                    <Button type="submit" size="sm" isLoading={createMutation.isPending}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        {t('templates.createSubmit')}
                    </Button>

                    {createError && (
                        <p className="w-full text-sm font-medium text-destructive">{createError}</p>
                    )}
                </form>
            )}

            <TemplateList kind="diagram" basePath="/graph-templates" />
        </div>
    )
}
