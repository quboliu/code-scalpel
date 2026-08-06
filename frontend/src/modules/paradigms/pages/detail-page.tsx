'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Download, ExternalLink, History, Link2, Snowflake } from 'lucide-react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { ErrorState } from '@/components/hf/ErrorState'
import {
    currentParadigmVersionNo,
    fetchLinkedAssets,
    type LinkedAsset,
    PARADIGM_KIND_ICONS,
    ParadigmGlyph,
    ParadigmKindBadge,
    ParadigmMarkdown,
    ParadigmOriginBadge,
} from '@/components/paradigms'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
    api,
    type Paradigm,
    type ParadigmAssetKind,
    type ParadigmUpdateRequest,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'

import { ParadigmEditForm } from '../components/ParadigmEditForm'
import { ParadigmEditGate } from '../components/ParadigmEditGate'
import { safeMarkdownFileName } from '../model'

const ASSET_KIND_ORDER: ParadigmAssetKind[] = ['codeset', 'document', 'diagram']

export default function ParadigmDetailPage() {
    const params = useParams<{ id: string }>()
    const paradigmId = params.id
    const router = useRouter()
    const queryClient = useQueryClient()
    const { locale, t } = useI18n()
    const currentUserId = useAuthStore((state) => state.user?.id)
    const instanceId = useId().replace(/:/g, '')
    const headingIdPrefix = `paradigm-${paradigmId}-${instanceId}-`
    const [selectedVersionId, setSelectedVersionId] = useState('current')
    const [editing, setEditing] = useState(false)
    // T9-B #5：dirty 由 ParadigmEditForm 内部计算并上报，本页只持有结果做离开保护。
    const [editDirty, setEditDirty] = useState(false)
    // T9-B #1：冻结前确认。
    const [freezeConfirmOpen, setFreezeConfirmOpen] = useState(false)
    // T9-B #5：未保存离开的待决动作——取消编辑（discard）或站内导航（leave）。
    const [unsavedGuard, setUnsavedGuard] = useState<{ kind: 'discard' } | { kind: 'leave'; href: string } | null>(null)
    // T9-B #4：退出编辑态后焦点回正文顶部。
    const bodyTopRef = useRef<HTMLDivElement>(null)
    const wasEditingRef = useRef(false)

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
        queryFn: () => fetchLinkedAssets(paradigmId),
        enabled: Boolean(paradigmId),
    })

    const paradigm = paradigmQuery.data
    const isOwner = Boolean(paradigm && currentUserId === paradigm.owner_id)
    const versions = useMemo(() => versionsQuery.data?.versions ?? [], [versionsQuery.data?.versions])
    const currentVersionNo = paradigm ? currentParadigmVersionNo(paradigm, versions) : 1
    // 冻结新版本号 = 既有冻结版最大号 + 1（openapi：version_no 在范式内自增）；
    // 版本列表未加载时不给出号码，避免虚报。
    const nextFreezeVersionNo = versions.length > 0 ? Math.max(...versions.map((version) => version.version_no)) + 1 : 1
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
            setFreezeConfirmOpen(false)
            toast.success(t('paradigms.detail.freezeSuccess'))
        },
        onError: (error) => {
            setFreezeConfirmOpen(false)
            toast.error(error instanceof Error ? error.message : t('paradigms.detail.freezeError'))
        },
    })

    const beginEdit = () => {
        setSelectedVersionId('current')
        setEditing(true)
        updateMutation.reset()
    }

    // T9-B #4：编辑态退出（保存/取消）后焦点回正文顶部；进入时由表单 autoFocus 首字段。
    useEffect(() => {
        if (wasEditingRef.current && !editing) bodyTopRef.current?.focus()
        wasEditingRef.current = editing
    }, [editing])

    const unsavedActive = editing && editDirty

    // T9-B #5：dirty 时的浏览器级离开保护（刷新/关闭/硬跳）。
    useEffect(() => {
        if (!unsavedActive) return
        const handler = (event: BeforeUnloadEvent) => {
            event.preventDefault()
            event.returnValue = ''
        }
        window.addEventListener('beforeunload', handler)
        return () => window.removeEventListener('beforeunload', handler)
    }, [unsavedActive])

    // T9-B #5：dirty 时拦截站内锚点导航（侧栏/页内 Link），先弹确认再继续。
    // 导出 .md 的程序化锚点带 download 属性、外链/新窗口/修饰键点击均放行。
    useEffect(() => {
        if (!unsavedActive) return
        const handler = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0) return
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const anchor = (event.target as HTMLElement | null)?.closest?.('a[href]')
            if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) return
            const url = new URL(anchor.href, window.location.href)
            if (url.origin !== window.location.origin) return
            if (url.pathname === window.location.pathname && url.search === window.location.search) return
            event.preventDefault()
            event.stopPropagation()
            setUnsavedGuard({ kind: 'leave', href: `${url.pathname}${url.search}${url.hash}` })
        }
        document.addEventListener('click', handler, true)
        return () => document.removeEventListener('click', handler, true)
    }, [unsavedActive])

    // T9-B #5：取消编辑——dirty 时先经确认，干净时直接退出。
    const requestCancelEdit = () => {
        if (editDirty) {
            setUnsavedGuard({ kind: 'discard' })
            return
        }
        updateMutation.reset()
        setEditing(false)
    }

    const confirmUnsavedLeave = () => {
        if (!unsavedGuard) return
        if (unsavedGuard.kind === 'discard') {
            updateMutation.reset()
            setEditDirty(false)
            setEditing(false)
            setUnsavedGuard(null)
            return
        }
        const href = unsavedGuard.href
        setUnsavedGuard(null)
        router.push(href)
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
                <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <article className="min-w-0">
                        <header className="cs-paradigm-hairline rounded-2xl bg-white p-6 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-800">
                            <div className="flex flex-wrap items-baseline gap-2.5">
                                <ParadigmGlyph className="text-[22px]" />
                                <h1 className="min-w-0 text-[24px] font-semibold leading-tight tracking-tight text-gray-950 dark:text-gray-100">
                                    {paradigm.title}
                                </h1>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                <ParadigmKindBadge kind={paradigm.target_kind} />
                                <ParadigmOriginBadge origin={paradigm.origin} />
                            </div>
                            {paradigm.summary ? (
                                <p className="mt-3.5 max-w-3xl text-[13.5px] leading-6 text-gray-500 dark:text-gray-400">{paradigm.summary}</p>
                            ) : null}
                        </header>

                        <div ref={bodyTopRef} tabIndex={-1} className="py-6 focus:outline-none">
                            {editing ? (
                                <ParadigmEditForm
                                    key={`${paradigm.id}-${paradigm.updated_at}`}
                                    paradigm={paradigm}
                                    busy={updateMutation.isPending}
                                    error={updateMutation.error instanceof Error ? updateMutation.error.message : undefined}
                                    onCancel={requestCancelEdit}
                                    onSave={(request) => updateMutation.mutate(request)}
                                    onDirtyChange={setEditDirty}
                                />
                            ) : (
                                <>
                                    {selectedVersion ? (
                                        <div
                                            role="status"
                                            className="mb-5 flex max-w-[820px] flex-wrap items-center gap-3 rounded-xl border border-[var(--cs-accent)]/30 bg-[var(--cs-paradigm-soft)]/60 px-4 py-2.5"
                                        >
                                            <History className="h-3.5 w-3.5 shrink-0 text-[var(--cs-accent)]" />
                                            <p className="min-w-0 flex-1 text-[12.5px] leading-5 text-[var(--cs-accent-text)]">
                                                {t('paradigms.detail.viewingVersionBanner', {
                                                    version: selectedVersion.version_no,
                                                    current: currentVersionNo,
                                                })}
                                            </p>
                                            <Button type="button" size="sm" variant="outline" onClick={() => setSelectedVersionId('current')}>
                                                {t('paradigms.detail.backToCurrentVersion')}
                                            </Button>
                                        </div>
                                    ) : null}
                                    <ParadigmMarkdown
                                        markdown={displayedMarkdown}
                                        headingIdPrefix={headingIdPrefix}
                                        className="max-w-[820px]"
                                        dedupeTitle={paradigm.title}
                                    />
                                </>
                            )}
                        </div>
                    </article>

                    <aside className="space-y-4 lg:sticky lg:top-4">
                        {isOwner ? (
                            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-800">
                                <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                                    {t('paradigms.detail.actionsTitle')}
                                </h2>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {!editing ? <ParadigmEditGate origin={paradigm.origin} onBeginEdit={beginEdit} /> : null}
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setFreezeConfirmOpen(true)}
                                        isLoading={freezeMutation.isPending}
                                        disabled={editing || versionsQuery.isLoading}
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
                        ) : null}

                        <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-800">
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
                            onRetry={() => { void linkedAssetsQuery.refetch() }}
                            t={t}
                        />
                    </aside>
                </div>
            </div>

            {/* T9-B #1：冻结前确认——说明将创建的新版本号，pending 期间屏蔽一切关闭路径。 */}
            <ConfirmDialog
                open={freezeConfirmOpen}
                title={t('paradigms.detail.freezeConfirmTitle')}
                description={t('paradigms.detail.freezeConfirmDescription', { version: nextFreezeVersionNo })}
                confirmLabel={t('paradigms.detail.freezeConfirmLabel')}
                cancelLabel={t('paradigms.detail.confirmCancel')}
                pending={freezeMutation.isPending}
                onConfirm={() => freezeMutation.mutate()}
                onCancel={() => setFreezeConfirmOpen(false)}
            />

            {/* T9-B #5：未保存修改的离开确认（取消编辑 / 站内导航共用）。 */}
            <ConfirmDialog
                open={unsavedGuard !== null}
                title={t('paradigms.detail.unsavedTitle')}
                description={t('paradigms.detail.unsavedDescription')}
                confirmLabel={t('paradigms.detail.unsavedConfirm')}
                cancelLabel={t('paradigms.detail.confirmCancel')}
                danger
                onConfirm={confirmUnsavedLeave}
                onCancel={() => setUnsavedGuard(null)}
            />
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
    onRetry,
    t,
}: {
    assets: LinkedAsset[]
    loading: boolean
    error: boolean
    onRetry: () => void
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    const grouped = ASSET_KIND_ORDER.map((kind) => ({
        kind,
        assets: assets.filter((asset) => asset.link.asset_kind === kind),
    })).filter((group) => group.assets.length > 0)

    return (
        <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-800">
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
                    <ErrorState
                        variant="inline"
                        title={t('paradigms.detail.backlinksError')}
                        onRetry={onRetry}
                        retryLabel={t('paradigms.actions.retry')}
                    />
                ) : grouped.length === 0 ? (
                    <p className="text-[12px] leading-5 text-gray-400">{t('paradigms.detail.backlinksEmpty')}</p>
                ) : (
                    grouped.map((group) => {
                        const KindIcon = PARADIGM_KIND_ICONS[group.kind]
                        return (
                            <div key={group.kind}>
                                <h3 className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                                    {t(`paradigms.assetKind.${group.kind}`)}
                                    <span className="rounded-full bg-gray-100 px-1.5 py-px text-[9px] font-semibold tabular-nums text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                                        {group.assets.length}
                                    </span>
                                </h3>
                                <div className="space-y-1.5">
                                    {group.assets.map((asset) => (
                                        <Link
                                            key={asset.link.id}
                                            href={asset.href}
                                            className="group flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-gray-700 ring-1 ring-gray-100 transition-all motion-reduce:transition-none hover:bg-[var(--cs-paradigm-soft)]/70 hover:text-[var(--cs-accent-text)] hover:ring-blue-200/60 dark:text-gray-200 dark:ring-gray-800 dark:hover:bg-blue-950/20"
                                        >
                                            <KindIcon className="h-3.5 w-3.5 shrink-0 text-gray-400 transition-colors motion-reduce:transition-none group-hover:text-[var(--cs-accent)]" />
                                            <span className="min-w-0 flex-1 truncate font-medium">{asset.title}</span>
                                            <ExternalLink className="h-3 w-3 shrink-0 text-gray-300 transition-transform duration-150 motion-reduce:transition-none group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0 group-hover:text-[var(--cs-accent)]" />
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )
                    })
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
