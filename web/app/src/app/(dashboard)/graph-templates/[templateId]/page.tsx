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
import { Separator } from '@/components/ui/separator'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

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

    const templateQuery = useQuery({
        queryKey: ['template', templateId],
        queryFn: () => api.templates.get(templateId),
    })

    const versionsQuery = useQuery({
        queryKey: ['template-versions', templateId],
        queryFn: () => api.templates.versions(templateId),
    })

    useEffect(() => {
        if (!templateQuery.data) {
            return
        }
        setMetadataForm({
            summary: templateQuery.data.summary || '',
            tags: templateQuery.data.tags.join(', '),
            status: templateQuery.data.status,
            visibility: templateQuery.data.visibility === 'public' ? 'public' : 'private',
        })
    }, [templateQuery.data])

    const updateMutation = useMutation({
        mutationFn: () =>
            api.templates.update(templateId, {
                summary: metadataForm.summary.trim(),
                tags: metadataForm.tags
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean),
                status: metadataForm.status,
                visibility: metadataForm.visibility,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template', templateId] })
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setMetadataError('')
        },
        onError: (error) => {
            setMetadataError(error instanceof Error ? error.message : t('templateDetail.updateError'))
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
        onError: (error) => {
            setVersionError(error instanceof Error ? error.message : t('templateDetail.versionError'))
        },
    })

    const latestVersionLabel = useMemo(() => {
        const latestVersion = templateQuery.data?.latest_version
        if (!latestVersion) {
            return t('templateDetail.noVersions')
        }
        return `v${latestVersion.version_no} · ${formatDate(latestVersion.created_at, locale)}`
    }, [locale, t, templateQuery.data?.latest_version])

    const handleUpdateMetadata = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setMetadataError('')
        updateMutation.mutate()
    }

    const handleCreateVersion = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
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
                <Skeleton className="h-4 w-96" />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-20" />
                    ))}
                </div>
            </div>
        )
    }

    if (!templateQuery.data) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('templateDetail.notFound')}
            </div>
        )
    }

    const template = templateQuery.data
    const versions = versionsQuery.data?.versions || []

    return (
        <div className="space-y-6 p-6">
            <div>
                <Link
                    href="/graph-templates"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('templateDetail.backToTemplates')}
                </Link>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">{template.name}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{template.summary || template.slug}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{template.kind}</Badge>
                    <Badge variant="secondary">{template.engine}</Badge>
                    <Badge variant="outline">{template.visibility}</Badge>
                    <Badge variant={template.status === 'active' ? 'success' : template.status === 'archived' ? 'warning' : 'outline'}>
                        {template.status}
                    </Badge>
                </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('templateDetail.stats.latestVersion'), value: template.latest_version_no },
                    { label: t('templateDetail.stats.totalVersions'), value: versions.length },
                    { label: t('templateDetail.stats.defaultVersion'), value: template.default_version?.version_no || 0 },
                    { label: t('templateDetail.stats.updated'), value: latestVersionLabel },
                ].map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                            <p className="mt-2 text-xl font-bold text-foreground">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('templateDetail.metadataTitle')}</CardTitle>
                        <p className="text-sm text-muted-foreground">{t('templateDetail.metadataDescription')}</p>
                    </CardHeader>
                    <CardContent>
                        <form className="space-y-4" onSubmit={handleUpdateMetadata}>
                            <Textarea
                                label={t('templates.fields.summary')}
                                className="min-h-[140px]"
                                value={metadataForm.summary}
                                onChange={(event) => setMetadataForm((current) => ({ ...current, summary: event.target.value }))}
                            />

                            <Input
                                label={t('templates.fields.tags')}
                                value={metadataForm.tags}
                                onChange={(event) => setMetadataForm((current) => ({ ...current, tags: event.target.value }))}
                                placeholder="module, architecture"
                            />

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Select
                                    label={t('templates.fields.status')}
                                    value={metadataForm.status}
                                    onChange={(event) =>
                                        setMetadataForm((current) => ({
                                            ...current,
                                            status: event.target.value as 'draft' | 'active' | 'archived',
                                        }))
                                    }
                                >
                                    <option value="draft">{t('templates.status.draft')}</option>
                                    <option value="active">{t('templates.status.active')}</option>
                                    <option value="archived">{t('templates.status.archived')}</option>
                                </Select>

                                <Select
                                    label={t('templates.fields.visibility')}
                                    value={metadataForm.visibility}
                                    onChange={(event) =>
                                        setMetadataForm((current) => ({
                                            ...current,
                                            visibility: event.target.value as 'private' | 'public',
                                        }))
                                    }
                                >
                                    <option value="private">{t('templates.visibility.private')}</option>
                                    <option value="public">{t('templates.visibility.public')}</option>
                                </Select>
                            </div>

                            {metadataError ? <p className="text-sm font-medium text-destructive">{metadataError}</p> : null}

                            <div className="flex flex-wrap gap-3">
                                <Button type="submit" isLoading={updateMutation.isPending}>
                                    {t('templateDetail.saveMetadata')}
                                </Button>
                                <Link href="/graph-templates">
                                    <Button type="button" variant="outline">
                                        {t('templateDetail.backToTemplates')}
                                    </Button>
                                </Link>
                            </div>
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
                                onChange={(event) => setVersionForm((current) => ({ ...current, title: event.target.value }))}
                            />

                            <Textarea
                                label={t('templateDetail.fields.systemPrompt')}
                                className="min-h-[120px]"
                                value={versionForm.system_prompt}
                                onChange={(event) => setVersionForm((current) => ({ ...current, system_prompt: event.target.value }))}
                            />

                            <Textarea
                                label={t('templateDetail.fields.instructionPrompt')}
                                className="min-h-[120px]"
                                value={versionForm.instruction_prompt}
                                onChange={(event) => setVersionForm((current) => ({ ...current, instruction_prompt: event.target.value }))}
                            />

                            <Textarea
                                label={t('templateDetail.fields.templateBody')}
                                className="min-h-[180px] font-mono text-[13px]"
                                value={versionForm.template_body}
                                onChange={(event) => setVersionForm((current) => ({ ...current, template_body: event.target.value }))}
                                required
                            />

                            <div className="grid gap-4">
                                <JsonField
                                    label={t('templateDetail.fields.contentSchema')}
                                    value={versionForm.content_schema}
                                    onChange={(value) => setVersionForm((current) => ({ ...current, content_schema: value }))}
                                />
                                <JsonField
                                    label={t('templateDetail.fields.themeConfig')}
                                    value={versionForm.theme_config}
                                    onChange={(value) => setVersionForm((current) => ({ ...current, theme_config: value }))}
                                />
                                <JsonField
                                    label={t('templateDetail.fields.validationRules')}
                                    value={versionForm.validation_rules}
                                    onChange={(value) => setVersionForm((current) => ({ ...current, validation_rules: value }))}
                                />
                            </div>

                            <label className="flex items-center gap-3 rounded-md border border-input bg-background px-4 py-3 text-sm font-medium text-foreground">
                                <input
                                    type="checkbox"
                                    checked={versionForm.is_default}
                                    onChange={(event) => setVersionForm((current) => ({ ...current, is_default: event.target.checked }))}
                                />
                                {t('templateDetail.fields.isDefault')}
                            </label>

                            {versionError ? <p className="text-sm font-medium text-destructive">{versionError}</p> : null}

                            <Button type="submit" className="w-full" isLoading={createVersionMutation.isPending}>
                                <Sparkles className="mr-1.5 h-4 w-4" />
                                {t('templateDetail.createVersion')}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>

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
                                        {version.is_default ? (
                                            <Badge variant="success" className="gap-1">
                                                <CheckCircle2 className="h-3 w-3" />
                                                {t('templateDetail.defaultVersion')}
                                            </Badge>
                                        ) : null}
                                        <Badge variant="outline" className="gap-1">
                                            <Clock3 className="h-3 w-3" />
                                            {version.created_by || t('common.unknown')}
                                        </Badge>
                                    </div>
                                </div>

                                <div className="mt-4 grid gap-4 xl:grid-cols-2">
                                    <details className="rounded-md border border-border bg-muted/30 p-4">
                                        <summary className="cursor-pointer text-sm font-medium text-foreground">{t('templateDetail.fields.templateBody')}</summary>
                                        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-md bg-foreground px-4 py-3 text-xs leading-6 text-background">
                                            {version.template_body}
                                        </pre>
                                    </details>
                                    <details className="rounded-md border border-border bg-muted/30 p-4">
                                        <summary className="cursor-pointer text-sm font-medium text-foreground">{t('templateDetail.versionPayloads')}</summary>
                                        <div className="mt-3 space-y-3">
                                            <PayloadPreview label={t('templateDetail.fields.contentSchema')} value={version.content_schema} />
                                            <PayloadPreview label={t('templateDetail.fields.themeConfig')} value={version.theme_config} />
                                            <PayloadPreview label={t('templateDetail.fields.validationRules')} value={version.validation_rules} />
                                        </div>
                                    </details>
                                </div>
                            </div>
                        ))
                    )}
                </CardContent>
            </Card>
        </div>
    )
}

function JsonField({
    label,
    value,
    onChange,
}: {
    label: string
    value: string
    onChange: (value: string) => void
}) {
    return (
        <Textarea
            label={label}
            className="min-h-[140px] font-mono text-[13px]"
            value={value}
            onChange={(event) => onChange(event.target.value)}
        />
    )
}

function PayloadPreview({ label, value }: { label: string; value: unknown }) {
    return (
        <div className="rounded-md border border-border bg-card p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <FileJson2 className="h-3.5 w-3.5" />
                {label}
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap text-xs leading-6 text-foreground">{JSON.stringify(value, null, 2)}</pre>
        </div>
    )
}
