'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Download, ExternalLink, FileText, History, Link2, Snowflake } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useId, useMemo, useState } from 'react'
import { toast } from 'sonner'

import {
    currentParadigmVersionNo,
    ParadigmMarkdown,
    ParadigmOriginBadge,
    paradigmAssetHref,
} from '@/components/paradigms'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
    api,
    type Paradigm,
    type ParadigmAssetKind,
    type ParadigmAssetLink,
    type ParadigmUpdateRequest,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'

import { ParadigmEditForm } from '../components/ParadigmEditForm'
import { ParadigmEditGate } from '../components/ParadigmEditGate'
import { safeMarkdownFileName, shortAssetId } from '../model'

type LinkedAsset = {
    link: ParadigmAssetLink
    title: string
    href: string
}

const ASSET_KIND_ORDER: ParadigmAssetKind[] = ['codeset', 'document', 'diagram']

async function hydrateLinkedAsset(link: ParadigmAssetLink): Promise<LinkedAsset> {
    let title = shortAssetId(link.asset_id)
    try {
        switch (link.asset_kind) {
            case 'codeset': {
                const project = await api.projects.get(link.asset_id)
                title = project.name || title
                break
            }
            case 'document': {
                const document = await api.documents.get(link.asset_id)
                title = document.title || title
                break
            }
            case 'diagram': {
                const diagram = await api.diagramSets.get(link.asset_id)
                title = diagram.name || title
                break
            }
        }
    } catch {
        // 反链本身仍可导航；资产标题水合失败时诚实退化为短 ID。
    }

    return {
        link,
        title,
        href: paradigmAssetHref(link.asset_kind, link.asset_id),
    }
}

export default function ParadigmDetailPage() {
    const params = useParams<{ id: string }>()
    const paradigmId = params.id
    const queryClient = useQueryClient()
    const { locale, t } = useI18n()
    const instanceId = useId().replace(/:/g, '')
    const headingIdPrefix = `paradigm-${paradigmId}-${instanceId}-`
    const [selectedVersionId, setSelectedVersionId] = useState('current')
    const [editing, setEditing] = useState(false)

    const paradigmQuery = useQuery({
        queryKey: ['paradigms', 'detail', paradigmId],
        queryFn: () => api.paradigms.get(paradigmId),
        enabled: Boolean(paradigmId),
    })
    const versionsQuery = useQuery({
        queryKey: ['paradigms', 'versions', paradigmId],
        queryFn: () => api.paradigms.listVersions(paradigmId),
        enabled: Boolean(paradigmId),
    })
    const linkedAssetsQuery = useQuery({
        queryKey: ['paradigms', 'links', paradigmId],
        queryFn: async () => {
            const response = await api.paradigms.listLinks(paradigmId)
            const assets = await Promise.all(response.links.map(hydrateLinkedAsset))
            return { ...response, assets }
        },
        enabled: Boolean(paradigmId),
    })

    const paradigm = paradigmQuery.data
    const versions = useMemo(() => versionsQuery.data?.versions ?? [], [versionsQuery.data?.versions])
    const currentVersionNo = paradigm ? currentParadigmVersionNo(paradigm, versions) : 1
    const selectedVersion = versions.find((version) => version.id === selectedVersionId)
    const displayedMarkdown = selectedVersion?.body_markdown ?? paradigm?.body_markdown ?? ''

    useEffect(() => {
        if (selectedVersionId === 'current') return
        if (!versions.some((version) => version.id === selectedVersionId)) setSelectedVersionId('current')
    }, [selectedVersionId, versions])

    const updateMutation = useMutation({
        mutationFn: (request: ParadigmUpdateRequest) => api.paradigms.update(paradigmId, request),
        onSuccess: (updated) => {
            queryClient.setQueryData(['paradigms', 'detail', paradigmId], updated)
            queryClient.invalidateQueries({ queryKey: ['paradigms', 'shelf'] })
            setSelectedVersionId('current')
            setEditing(false)
            toast.success(t('paradigms.detail.updateSuccess'))
        },
    })

    const freezeMutation = useMutation({
        mutationFn: () => api.paradigms.freezeVersion(paradigmId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['paradigms', 'versions', paradigmId] })
            queryClient.invalidateQueries({ queryKey: ['paradigms', 'shelf'] })
            setSelectedVersionId('current')
            toast.success(t('paradigms.detail.freezeSuccess'))
        },
        onError: (error) => toast.error(error instanceof Error ? error.message : t('paradigms.detail.freezeError')),
    })

    const beginEdit = () => {
        setSelectedVersionId('current')
        setEditing(true)
        updateMutation.reset()
    }

    const exportMarkdown = () => {
        if (!paradigm) return
        const url = URL.createObjectURL(new Blob([paradigm.body_markdown], { type: 'text/markdown;charset=utf-8' }))
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = safeMarkdownFileName(paradigm.title)
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        URL.revokeObjectURL(url)
    }

    if (paradigmQuery.isLoading) return <ParadigmDetailSkeleton />

    if (paradigmQuery.isError || !paradigm) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
                <div className="mx-auto max-w-3xl px-4 py-12 text-center">
                    <h1 className="text-lg font-semibold text-gray-950 dark:text-gray-100">
                        {t('paradigms.detail.notFoundTitle')}
                    </h1>
                    <p className="mt-2 text-sm text-gray-500">
                        {paradigmQuery.error instanceof Error ? paradigmQuery.error.message : t('paradigms.detail.notFoundDescription')}
                    </p>
                    <Button asChild variant="outline" className="mt-5">
                        <Link href="/paradigms"><ArrowLeft className="mr-1.5 h-4 w-4" />{t('paradigms.actions.backToShelf')}</Link>
                    </Button>
                </div>
            </main>
        )
    }

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
                <nav aria-label={t('paradigms.detail.breadcrumbLabel')} className="flex items-center gap-1.5 text-[12px] text-gray-400">
                    <Link href="/paradigms" className="hover:text-[var(--cs-accent-text)]">{t('paradigms.shelf.myAssets')}</Link>
                    <span>/</span>
                    <Link href="/paradigms" className="hover:text-[var(--cs-accent-text)]">{t('paradigms.moduleLabel')}</Link>
                    <span>/</span>
                    <strong className="min-w-0 truncate font-semibold text-gray-700 dark:text-gray-200">{paradigm.title}</strong>
                </nav>

                <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <article className="min-w-0">
                        <header className="border-b border-gray-100 pb-5 dark:border-gray-800">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[22px] text-[var(--cs-accent)]">✦</span>
                                <h1 className="min-w-0 text-2xl font-semibold leading-tight text-gray-950 dark:text-gray-100">
                                    {paradigm.title}
                                </h1>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <ParadigmOriginBadge origin={paradigm.origin} />
                                <span className="rounded-full bg-[var(--cs-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cs-accent-text)]">
                                    {t(`paradigms.targetKind.${paradigm.target_kind}`)}
                                </span>
                                {selectedVersion ? (
                                    <span className="text-[11px] text-gray-400">
                                        {t('paradigms.detail.viewingVersion', { version: selectedVersion.version_no })}
                                    </span>
                                ) : null}
                            </div>
                            {paradigm.summary ? (
                                <p className="mt-3 max-w-3xl text-sm leading-6 text-gray-500 dark:text-gray-400">{paradigm.summary}</p>
                            ) : null}
                        </header>

                        <div className="py-6">
                            {editing ? (
                                <ParadigmEditForm
                                    key={`${paradigm.id}-${paradigm.updated_at}`}
                                    paradigm={paradigm}
                                    busy={updateMutation.isPending}
                                    error={updateMutation.error instanceof Error ? updateMutation.error.message : undefined}
                                    onCancel={() => {
                                        updateMutation.reset()
                                        setEditing(false)
                                    }}
                                    onSave={(request) => updateMutation.mutate(request)}
                                />
                            ) : (
                                <ParadigmMarkdown
                                    markdown={displayedMarkdown}
                                    headingIdPrefix={headingIdPrefix}
                                    className="max-w-none"
                                />
                            )}
                        </div>
                    </article>

                    <aside className="space-y-4 lg:sticky lg:top-4">
                        <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-950">
                            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                                {t('paradigms.detail.metadataTitle')}
                            </h2>
                            <dl className="mt-3 space-y-3 text-[12px]">
                                <MetaRow label={t('paradigms.detail.originLabel')} value={<ParadigmOriginBadge origin={paradigm.origin} />} />
                                <MetaRow label={t('paradigms.detail.targetKindLabel')} value={t(`paradigms.targetKind.${paradigm.target_kind}`)} />
                                <div>
                                    <dt className="mb-1 text-gray-400">{t('paradigms.detail.versionLabel')}</dt>
                                    <dd>
                                        <Select
                                            aria-label={t('paradigms.detail.versionSelectLabel')}
                                            value={selectedVersionId}
                                            onChange={(event) => setSelectedVersionId(event.target.value)}
                                            disabled={versionsQuery.isLoading || editing}
                                            className="h-8 rounded-lg py-1 text-[12px]"
                                        >
                                            <option value="current">{t('paradigms.detail.currentVersion', { version: currentVersionNo })}</option>
                                            {versions.map((version) => (
                                                <option key={version.id} value={version.id}>
                                                    {t(
                                                        version.label
                                                            ? 'paradigms.detail.frozenVersionLabeled'
                                                            : 'paradigms.detail.frozenVersion',
                                                        { version: version.version_no, label: version.label },
                                                    )}
                                                </option>
                                            ))}
                                        </Select>
                                    </dd>
                                </div>
                                <MetaRow
                                    label={t('paradigms.detail.applicabilityLabel')}
                                    value={paradigm.applicability || t('paradigms.detail.noApplicability')}
                                    stacked
                                />
                                <MetaRow
                                    label={t('paradigms.detail.userEditedLabel')}
                                    value={paradigm.user_edited ? t('paradigms.detail.userEditedYes') : t('paradigms.detail.userEditedNo')}
                                />
                                <MetaRow label={t('paradigms.detail.updatedLabel')} value={formatDate(paradigm.updated_at, locale)} />
                            </dl>
                        </section>

                        <BacklinksPanel
                            assets={linkedAssetsQuery.data?.assets ?? []}
                            loading={linkedAssetsQuery.isLoading}
                            error={linkedAssetsQuery.isError}
                            t={t}
                        />

                        <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-950">
                            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                                {t('paradigms.detail.actionsTitle')}
                            </h2>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {!editing ? <ParadigmEditGate origin={paradigm.origin} onBeginEdit={beginEdit} /> : null}
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => freezeMutation.mutate()}
                                    isLoading={freezeMutation.isPending}
                                    disabled={editing}
                                    className="gap-1.5"
                                >
                                    <Snowflake className="h-3.5 w-3.5" />
                                    {t('paradigms.actions.freeze')}
                                </Button>
                                <Button type="button" size="sm" variant="outline" onClick={exportMarkdown} className="gap-1.5">
                                    <Download className="h-3.5 w-3.5" />
                                    {t('paradigms.actions.exportMarkdown')}
                                </Button>
                            </div>
                        </section>
                    </aside>
                </div>
            </div>
        </main>
    )
}

function MetaRow({ label, value, stacked = false }: { label: string; value: React.ReactNode; stacked?: boolean }) {
    return (
        <div className={stacked ? 'space-y-1' : 'flex items-start justify-between gap-3'}>
            <dt className="shrink-0 text-gray-400">{label}</dt>
            <dd className={`${stacked ? 'leading-5' : 'text-right'} text-gray-700 dark:text-gray-200`}>{value}</dd>
        </div>
    )
}

function BacklinksPanel({
    assets,
    loading,
    error,
    t,
}: {
    assets: LinkedAsset[]
    loading: boolean
    error: boolean
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    const grouped = ASSET_KIND_ORDER.map((kind) => ({
        kind,
        assets: assets.filter((asset) => asset.link.asset_kind === kind),
    })).filter((group) => group.assets.length > 0)

    return (
        <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-950">
            <div className="flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 text-[var(--cs-accent)]" />
                <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                    {t('paradigms.detail.backlinksTitle')}
                </h2>
                {!loading && !error ? <span className="ml-auto text-[11px] text-gray-400">{assets.length}</span> : null}
            </div>

            <div className="mt-3 space-y-4">
                {loading ? (
                    <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
                ) : error ? (
                    <p className="text-[12px] leading-5 text-red-600">{t('paradigms.detail.backlinksError')}</p>
                ) : grouped.length === 0 ? (
                    <p className="text-[12px] leading-5 text-gray-400">{t('paradigms.detail.backlinksEmpty')}</p>
                ) : (
                    grouped.map((group) => (
                        <div key={group.kind}>
                            <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                                {t(`paradigms.assetKind.${group.kind}`)}
                            </h3>
                            <div className="space-y-1.5">
                                {group.assets.map((asset) => (
                                    <Link
                                        key={asset.link.id}
                                        href={asset.href}
                                        className="group flex items-center gap-2 rounded-lg border border-gray-100 px-2.5 py-2 text-[12px] text-gray-700 transition-colors hover:border-blue-100 hover:bg-blue-50/60 hover:text-[var(--cs-accent-text)] dark:border-gray-800 dark:text-gray-200 dark:hover:bg-blue-950/20"
                                    >
                                        <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400 group-hover:text-[var(--cs-accent)]" />
                                        <span className="min-w-0 flex-1 truncate">{asset.title}</span>
                                        <ExternalLink className="h-3 w-3 shrink-0 text-gray-300" />
                                    </Link>
                                ))}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </section>
    )
}

function ParadigmDetailSkeleton() {
    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
                <Skeleton className="h-3 w-52" />
                <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="space-y-4">
                        <Skeleton className="h-9 w-3/5" />
                        <Skeleton className="h-4 w-4/5" />
                        <Skeleton className="mt-8 h-[520px] w-full" />
                    </div>
                    <div className="space-y-4">
                        <Skeleton className="h-64 w-full rounded-xl" />
                        <Skeleton className="h-52 w-full rounded-xl" />
                    </div>
                </div>
            </div>
        </main>
    )
}
