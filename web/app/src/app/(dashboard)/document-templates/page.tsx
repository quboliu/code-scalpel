'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, FileText, Plus, Save } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentTemplateAdmin } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'

export default function DocumentTemplatesPage() {
    const queryClient = useQueryClient()
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [name, setName] = useState('')
    const [slug, setSlug] = useState('')
    const [description, setDescription] = useState('')
    const [body, setBody] = useState('# {{ title }}\n\n## 背景\n\n{{ goal }}')

    const templatesQuery = useQuery({
        queryKey: ['document-templates'],
        queryFn: () => api.documentTemplates.list(),
    })
    const templates = templatesQuery.data?.templates ?? []
    const selected = useMemo(
        () => templates.find((template) => template.id === selectedId) ?? templates[0] ?? null,
        [selectedId, templates],
    )

    const refresh = () => queryClient.invalidateQueries({ queryKey: ['document-templates'] })

    const createMutation = useMutation({
        mutationFn: () => api.documentTemplates.create({
            name: name.trim(),
            slug: slug.trim() || undefined,
            description: description.trim() || undefined,
            tags: ['workbench-doc'],
            body_markdown: body,
        }),
        onSuccess: async (template) => {
            setSelectedId(template.id)
            await refresh()
            toast.success('模板已创建')
        },
        onError: (err) => toast.error(errorMessage(err, '创建模板失败')),
    })

    const updateMutation = useMutation({
        mutationFn: () => {
            if (!selected) throw new Error('missing template')
            return api.documentTemplates.update(selected.id, {
                name: name.trim() || selected.name,
                description: description.trim(),
                category: selected.category || 'workbench-doc',
                tags: ['workbench-doc'],
            })
        },
        onSuccess: async () => {
            await refresh()
            toast.success('模板信息已更新')
        },
        onError: (err) => toast.error(errorMessage(err, '更新模板失败')),
    })

    const createVersionMutation = useMutation({
        mutationFn: () => {
            if (!selected) throw new Error('missing template')
            return api.documentTemplates.createVersion(selected.id, {
                body_markdown: body,
                variables_schema: {},
                diagram_slots: [],
                sample_context: {},
                set_default: true,
            })
        },
        onSuccess: async () => {
            await refresh()
            toast.success('新版本已创建并设为默认')
        },
        onError: (err) => toast.error(errorMessage(err, '创建版本失败')),
    })

    const archiveMutation = useMutation({
        mutationFn: (templateId: string) => api.documentTemplates.archive(templateId),
        onSuccess: async () => {
            setSelectedId(null)
            await refresh()
            toast.success('模板已归档')
        },
        onError: (err) => toast.error(errorMessage(err, '归档失败')),
    })

    const setDefaultMutation = useMutation({
        mutationFn: ({ templateId, versionId }: { templateId: string; versionId: string }) =>
            api.documentTemplates.setDefaultVersion(templateId, versionId),
        onSuccess: async () => {
            await refresh()
            toast.success('默认版本已更新')
        },
        onError: (err) => toast.error(errorMessage(err, '设置默认版本失败')),
    })

    const selectTemplate = (template: DocumentTemplateAdmin) => {
        setSelectedId(template.id)
        setName(template.name)
        setSlug(template.slug)
        setDescription(template.description ?? '')
        setBody(template.versions?.[0]?.body_markdown ?? '# {{ title }}')
    }

    return (
        <main className="min-h-[calc(100vh-4rem)] bg-[#f6f1e8] p-6">
            <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
                <section className="rounded-2xl border border-black/10 bg-white/80 p-4 shadow-sm">
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <h1 className="text-xl font-semibold text-black">Document templates</h1>
                            <p className="text-xs text-muted-foreground">管理 Workbench Doc 模板和版本</p>
                        </div>
                        <Badge variant="outline">{templates.length}</Badge>
                    </div>
                    {templatesQuery.isLoading ? (
                        <div className="space-y-2">
                            <Skeleton className="h-16" />
                            <Skeleton className="h-16" />
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {templates.map((template) => (
                                <button
                                    key={template.id}
                                    type="button"
                                    onClick={() => selectTemplate(template)}
                                    className={[
                                        'w-full rounded-xl border p-3 text-left transition',
                                        selected?.id === template.id ? 'border-black bg-[#fff7dc]' : 'border-black/10 bg-white hover:bg-muted/40',
                                    ].join(' ')}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-sm font-medium">{template.name}</span>
                                        <Badge variant={template.visibility === 'system' ? 'secondary' : 'outline'}>{template.visibility}</Badge>
                                    </div>
                                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{template.description || template.slug}</p>
                                    <p className="mt-1 text-[10px] text-muted-foreground">{template.versions?.length ?? 0} versions</p>
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                <section className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <FileText className="h-5 w-5" />
                            <div>
                                <h2 className="text-lg font-semibold">{selected ? selected.name : '创建新模板'}</h2>
                                <p className="text-xs text-muted-foreground">
                                    {selected ? `更新于 ${formatDate(selected.updated_at, 'zh')}` : 'Private template'}
                                </p>
                            </div>
                        </div>
                        {selected?.visibility === 'private' ? (
                            <Button variant="outline" size="sm" onClick={() => archiveMutation.mutate(selected.id)}>
                                <Archive className="mr-1 h-3.5 w-3.5" />
                                归档
                            </Button>
                        ) : null}
                    </div>

                    <div className="grid gap-3 lg:grid-cols-2">
                        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="模板名称" />
                        <Input value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="slug" disabled={Boolean(selected)} />
                    </div>
                    <Textarea className="mt-3 min-h-20" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="描述" />
                    <Textarea className="mt-3 min-h-[360px] font-mono text-xs" value={body} onChange={(event) => setBody(event.target.value)} />

                    <div className="mt-4 flex flex-wrap gap-2">
                        <Button disabled={!name.trim() || !body.trim() || createMutation.isPending} isLoading={createMutation.isPending} onClick={() => createMutation.mutate()}>
                            <Plus className="mr-1 h-4 w-4" />
                            创建模板
                        </Button>
                        <Button variant="outline" disabled={!selected || selected.visibility === 'system' || updateMutation.isPending} isLoading={updateMutation.isPending} onClick={() => updateMutation.mutate()}>
                            <Save className="mr-1 h-4 w-4" />
                            保存信息
                        </Button>
                        <Button variant="secondary" disabled={!selected || selected.visibility === 'system' || !body.trim() || createVersionMutation.isPending} isLoading={createVersionMutation.isPending} onClick={() => createVersionMutation.mutate()}>
                            新建版本并设默认
                        </Button>
                    </div>

                    {selected?.versions?.length ? (
                        <div className="mt-5 space-y-2">
                            <h3 className="text-sm font-medium">版本</h3>
                            {selected.versions.map((version) => (
                                <div key={version.id} className="flex items-center justify-between rounded-lg border border-border p-2 text-xs">
                                    <span>v{version.version_no}</span>
                                    <div className="flex items-center gap-2">
                                        {selected.default_version_id === version.id ? <Badge>default</Badge> : null}
                                        {selected.visibility === 'private' && selected.default_version_id !== version.id ? (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-7 px-2 text-[11px]"
                                                disabled={setDefaultMutation.isPending}
                                                onClick={() => setDefaultMutation.mutate({ templateId: selected.id, versionId: version.id })}
                                            >
                                                设为默认
                                            </Button>
                                        ) : null}
                                        <span className="text-muted-foreground">{formatDate(version.created_at, 'zh')}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : null}
                </section>
            </div>
        </main>
    )
}

function errorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) return error.message
    return fallback
}
