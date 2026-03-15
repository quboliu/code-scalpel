'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Clock3, FileJson2, Sparkles } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'

const initialVersionForm = {
    title: '',
    system_prompt: '',
    instruction_prompt: '',
    content_schema: '{\n  "sections": []\n}',
    template_body: '',
    theme_config: '{\n  "palette": "sand-slate"\n}',
    validation_rules: '{\n  "required_headings": []\n}',
    is_default: true,
}

export default function TemplateDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const templateId = params.templateId as string
    const queryClient = useQueryClient()
    const [metadataForm, setMetadataForm] = useState({
        summary: '',
        tags: '',
        status: 'draft' as 'draft' | 'active' | 'archived',
        visibility: 'private' as 'private' | 'public',
    })
    const [versionForm, setVersionForm] = useState(initialVersionForm)
    const [metadataError, setMetadataError] = useState('')
    const [versionError, setVersionError] = useState('')

    // Live preview source: use version form's template_body, fallback to latest version
    const [previewSource, setPreviewSource] = useState('')

    const templateQuery = useQuery({
        queryKey: ['template', templateId],
        queryFn: () => api.templates.get(templateId),
    })

    const versionsQuery = useQuery({
        queryKey: ['template-versions', templateId],
        queryFn: () => api.templates.versions(templateId),
    })

    useEffect(() => {
        if (!templateQuery.data) return
        setMetadataForm({
            summary: templateQuery.data.summary || '',
            tags: templateQuery.data.tags.join(', '),
            status: templateQuery.data.status,
            visibility: templateQuery.data.visibility === 'public' ? 'public' : 'private',
        })
    }, [templateQuery.data])

    // Set preview from latest version body when versions load
    useEffect(() => {
        if (!versionsQuery.data?.versions?.length) return
        if (previewSource) return // don't overwrite if user is editing
        const latest = versionsQuery.data.versions[0]
        if (latest?.template_body) {
            setPreviewSource(latest.template_body)
        }
    }, [versionsQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps

    // Update preview when editing template_body
    useEffect(() => {
        if (versionForm.template_body) {
            setPreviewSource(versionForm.template_body)
        }
    }, [versionForm.template_body])

    const updateMutation = useMutation({
        mutationFn: () =>
            api.templates.update(templateId, {
                summary: metadataForm.summary.trim(),
                tags: metadataForm.tags.split(',').map((s) => s.trim()).filter(Boolean),
                status: metadataForm.status,
                visibility: metadataForm.visibility,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template', templateId] })
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setMetadataError('')
        },
        onError: (err) => {
            setMetadataError(err instanceof Error ? err.message : t('templateDetail.updateError'))
        },
    })

    const createVersionMutation = useMutation({
        mutationFn: () =>
            api.templates.createVersion(templateId, {
                title: versionForm.title.trim() || undefined,
                system_prompt: versionForm.system_prompt,
                instruction_prompt: versionForm.instruction_prompt,
                content_schema: JSON.parse(versionForm.content_schema),
                template_body: versionForm.template_body,
                theme_config: JSON.parse(versionForm.theme_config),
                validation_rules: JSON.parse(versionForm.validation_rules),
                is_default: versionForm.is_default,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template', templateId] })
            queryClient.invalidateQueries({ queryKey: ['template-versions', templateId] })
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setVersionError('')
            setVersionForm(initialVersionForm)
        },
        onError: (err) => {
            setVersionError(err instanceof Error ? err.message : t('templateDetail.versionError'))
        },
    })

    const latestVersionLabel = useMemo(() => {
        const v = templateQuery.data?.latest_version
        if (!v) return t('templateDetail.noVersions')
        return `v${v.version_no} · ${formatDate(v.created_at, locale)}`
    }, [locale, t, templateQuery.data?.latest_version])

    const handleUpdateMetadata = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setMetadataError('')
        updateMutation.mutate()
    }

    const handleCreateVersion = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setVersionError('')
        try {
            JSON.parse(versionForm.content_schema)
            JSON.parse(versionForm.theme_config)
            JSON.parse(versionForm.validation_rules)
        } catch {
            setVersionError(t('templateDetail.invalidJson'))
            return
        }
        createVersionMutation.mutate()
    }

    if (templateQuery.isLoading || versionsQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-64" />
                <div className="grid gap-4 lg:grid-cols-2">
                    <Skeleton className="h-[400px]" />
                    <Skeleton className="h-[400px]" />
                </div>
            </div>
        )
    }

    if (!templateQuery.data) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {t('templateDetail.notFound')}
            </div>
        )
    }

    const template = templateQuery.data
    const versions = versionsQuery.data?.versions || []
    const engineKey = template.engine as GraphEngine
    const meta = ENGINE_META[engineKey] || ENGINE_META.mermaid

    return (
        <div className="space-y-6 p-6">
            {/* Back link */}
            <Link
                href="/graph-templates"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('templateDetail.backToTemplates')}
            </Link>

            {/* Title + badges */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">{template.name}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{template.summary || template.slug}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    <Badge className={`text-white ${meta.color}`}>{meta.label}</Badge>
                    <Badge variant="outline">{template.visibility}</Badge>
                    <Badge variant={template.status === 'active' ? 'success' : template.status === 'archived' ? 'warning' : 'outline'}>
                        {template.status}
                    </Badge>
                </div>
            </div>

            {/* ★★★ 核心区域：左右分栏 — 源码 | 渲染预览 ★★★ */}
            <div className="grid gap-4 lg:grid-cols-2" style={{ minHeight: 480 }}>
                {/* 左：源码编辑器 */}
                <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-4 py-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Source</span>
                        <span className="text-[11px] text-muted-foreground">{meta.label}</span>
                    </div>
                    <textarea
                        className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none placeholder:text-[#6c7086]"
                        value={previewSource}
                        onChange={(e) => {
                            setPreviewSource(e.target.value)
                            setVersionForm((c) => ({ ...c, template_body: e.target.value }))
                        }}
                        placeholder={`Enter ${meta.label} source code...`}
                        spellCheck={false}
                    />
                </div>

                {/* 右：渲染预览 */}
                <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center border-b border-border/40 bg-muted/30 px-4 py-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Preview</span>
                    </div>
                    <GraphRenderer
                        engine={engineKey}
                        source={previewSource}
                        className="flex-1 border-0 rounded-none min-h-[400px]"
                    />
                </div>
            </div>

            {/* Metadata + Version form (collapsible) */}
            <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('templateDetail.metadataTitle')}</CardTitle>
                        <p className="text-sm text-muted-foreground">{t('templateDetail.metadataDescription')}</p>
                    </CardHeader>
                    <CardContent>
                        <form className="space-y-4" onSubmit={handleUpdateMetadata}>
                            <Textarea
                                label={t('templates.fields.summary')}
                                className="min-h-[100px]"
                                value={metadataForm.summary}
                                onChange={(e) => setMetadataForm((c) => ({ ...c, summary: e.target.value }))}
                            />
                            <Input
                                label={t('templates.fields.tags')}
                                value={metadataForm.tags}
                                onChange={(e) => setMetadataForm((c) => ({ ...c, tags: e.target.value }))}
                                placeholder="module, architecture"
                            />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Select
                                    label={t('templates.fields.status')}
                                    value={metadataForm.status}
                                    onChange={(e) => setMetadataForm((c) => ({ ...c, status: e.target.value as any }))}
                                >
                                    <option value="draft">{t('templates.status.draft')}</option>
                                    <option value="active">{t('templates.status.active')}</option>
                                    <option value="archived">{t('templates.status.archived')}</option>
                                </Select>
                                <Select
                                    label={t('templates.fields.visibility')}
                                    value={metadataForm.visibility}
                                    onChange={(e) => setMetadataForm((c) => ({ ...c, visibility: e.target.value as any }))}
                                >
                                    <option value="private">{t('templates.visibility.private')}</option>
                                    <option value="public">{t('templates.visibility.public')}</option>
                                </Select>
                            </div>
                            {metadataError && <p className="text-sm font-medium text-destructive">{metadataError}</p>}
                            <Button type="submit" isLoading={updateMutation.isPending}>{t('templateDetail.saveMetadata')}</Button>
                        </form>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>{t('templateDetail.versionFormTitle')}</CardTitle>
                        <p className="text-sm text-muted-foreground">{t('templateDetail.versionFormDescription')}</p>
                    </CardHeader>
                    <CardContent>
                        <form className="space-y-4" onSubmit={handleCreateVersion}>
                            <Input
                                label={t('templateDetail.fields.title')}
                                value={versionForm.title}
                                onChange={(e) => setVersionForm((c) => ({ ...c, title: e.target.value }))}
                            />
                            <Textarea
                                label={t('templateDetail.fields.systemPrompt')}
                                className="min-h-[80px]"
                                value={versionForm.system_prompt}
                                onChange={(e) => setVersionForm((c) => ({ ...c, system_prompt: e.target.value }))}
                            />
                            <Textarea
                                label={t('templateDetail.fields.instructionPrompt')}
                                className="min-h-[80px]"
                                value={versionForm.instruction_prompt}
                                onChange={(e) => setVersionForm((c) => ({ ...c, instruction_prompt: e.target.value }))}
                            />
                            <div className="grid gap-4">
                                <JsonField label={t('templateDetail.fields.contentSchema')} value={versionForm.content_schema} onChange={(v) => setVersionForm((c) => ({ ...c, content_schema: v }))} />
                                <JsonField label={t('templateDetail.fields.themeConfig')} value={versionForm.theme_config} onChange={(v) => setVersionForm((c) => ({ ...c, theme_config: v }))} />
                                <JsonField label={t('templateDetail.fields.validationRules')} value={versionForm.validation_rules} onChange={(v) => setVersionForm((c) => ({ ...c, validation_rules: v }))} />
                            </div>
                            <label className="flex items-center gap-3 rounded-md border border-input bg-background px-4 py-3 text-sm font-medium text-foreground">
                                <input type="checkbox" checked={versionForm.is_default} onChange={(e) => setVersionForm((c) => ({ ...c, is_default: e.target.checked }))} />
                                {t('templateDetail.fields.isDefault')}
                            </label>
                            {versionError && <p className="text-sm font-medium text-destructive">{versionError}</p>}
                            <Button type="submit" className="w-full" isLoading={createVersionMutation.isPending}>
                                <Sparkles className="mr-1.5 h-4 w-4" />
                                {t('templateDetail.createVersion')}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>

            {/* Version history */}
            <Card>
                <CardHeader>
                    <CardTitle>{t('templateDetail.versionHistoryTitle')}</CardTitle>
                    <p className="text-sm text-muted-foreground">{t('templateDetail.versionHistoryDescription')}</p>
                </CardHeader>
                <CardContent className="space-y-3">
                    {versions.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-muted/50 px-5 py-6 text-sm text-muted-foreground">
                            {t('templateDetail.noVersions')}
                        </div>
                    ) : (
                        versions.map((version) => (
                            <div key={version.id} className="rounded-lg border border-border bg-card p-5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <p className="text-base font-semibold text-foreground">
                                            {version.title || `${t('templateDetail.versionLabel')} v${version.version_no}`}
                                        </p>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            v{version.version_no} · {formatDate(version.created_at, locale)}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {version.is_default && (
                                            <Badge variant="success" className="gap-1">
                                                <CheckCircle2 className="h-3 w-3" />
                                                {t('templateDetail.defaultVersion')}
                                            </Badge>
                                        )}
                                        <Badge variant="outline" className="gap-1">
                                            <Clock3 className="h-3 w-3" />
                                            {version.created_by || t('common.unknown')}
                                        </Badge>
                                        {/* Load into editor button */}
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-xs"
                                            onClick={() => setPreviewSource(version.template_body)}
                                        >
                                            Preview
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </CardContent>
            </Card>
        </div>
    )
}

function JsonField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return (
        <Textarea
            label={label}
            className="min-h-[100px] font-mono text-[13px]"
            value={value}
            onChange={(e) => onChange(e.target.value)}
        />
    )
}
