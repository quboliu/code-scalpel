'use client'

import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Download, ExternalLink, GitCompareArrows, X } from 'lucide-react'
import Link from 'next/link'
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { safeMarkdownFileName } from '@/modules/paradigms/model'
import { useAuthStore } from '@/stores/useAuthStore'

import { fetchLinkedAssets } from './linked-assets'
import { ParadigmGlyph } from './ParadigmGlyph'
import { PARADIGM_KIND_ICONS, ParadigmKindBadge } from './ParadigmKindBadge'
import { ParadigmMarkdown } from './ParadigmMarkdown'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'
import { currentParadigmVersionNo } from './paradigm-ui'

type ParadigmPeekContextValue = {
    openParadigm: (id: string) => void
}

const ParadigmPeekContext = createContext<ParadigmPeekContextValue | null>(null)

export function useParadigmPeek(): ParadigmPeekContextValue {
    const context = useContext(ParadigmPeekContext)
    if (!context) {
        throw new Error('useParadigmPeek must be used within ParadigmPeekProvider')
    }
    return context
}

function replaceParadigmSearchParam(paradigmId: string | null) {
    const url = new URL(window.location.href)
    if (paradigmId) {
        url.searchParams.set('paradigm', paradigmId)
    } else {
        url.searchParams.delete('paradigm')
    }
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

export function ParadigmPeekProvider({ children }: { children: ReactNode }) {
    const [paradigmId, setParadigmId] = useState<string | null>(null)

    useEffect(() => {
        const deepLinkedId = new URLSearchParams(window.location.search).get('paradigm')
        if (deepLinkedId) setParadigmId(deepLinkedId)
    }, [])

    const openParadigm = useCallback((id: string) => {
        if (!id) return
        replaceParadigmSearchParam(id)
        setParadigmId(id)
    }, [])

    const closeParadigm = useCallback(() => {
        replaceParadigmSearchParam(null)
        setParadigmId(null)
    }, [])

    const value = useMemo(() => ({ openParadigm }), [openParadigm])

    return (
        <ParadigmPeekContext.Provider value={value}>
            {children}
            {paradigmId ? (
                <ParadigmPeekDrawer
                    key={paradigmId}
                    paradigmId={paradigmId}
                    onClose={closeParadigm}
                />
            ) : null}
        </ParadigmPeekContext.Provider>
    )
}

export function ParadigmPeekDrawer({
    paradigmId,
    onClose,
}: {
    paradigmId: string
    onClose: () => void
}) {
    const { t } = useI18n()
    const currentUserId = useAuthStore((state) => state.user?.id)
    const reactId = useId().replace(/[^A-Za-z0-9_-]/g, '')
    const headingIdPrefix = `paradigm-peek-${reactId}-section-`
    const closeButtonRef = useRef<HTMLButtonElement>(null)
    const [entered, setEntered] = useState(false)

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
    const versions = versionsQuery.data?.versions ?? []
    const versionNo = paradigm ? currentParadigmVersionNo(paradigm, versions) : 1
    const assets = linkedAssetsQuery.data?.assets ?? []
    const isLoading = paradigmQuery.isPending || versionsQuery.isPending
    const isOwner = Boolean(paradigm && currentUserId === paradigm.owner_id)

    useEffect(() => {
        const frame = window.requestAnimationFrame(() => {
            setEntered(true)
        })
        return () => window.cancelAnimationFrame(frame)
    }, [])

    useEffect(() => {
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () => {
            document.body.style.overflow = previousOverflow
        }
    }, [])

    const retryParadigm = () => {
        void paradigmQuery.refetch()
        void versionsQuery.refetch()
    }

    const exportMarkdown = () => {
        if (!paradigm) return
        const url = URL.createObjectURL(
            new Blob([paradigm.body_markdown], { type: 'text/markdown;charset=utf-8' }),
        )
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = safeMarkdownFileName(paradigm.title)
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        URL.revokeObjectURL(url)
    }

    return (
        <DialogPrimitive.Root
            open
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogPrimitive.Portal>
                <DialogPrimitive.Content
                    asChild
                    aria-describedby={undefined}
                    onOpenAutoFocus={(event) => {
                        event.preventDefault()
                        closeButtonRef.current?.focus()
                    }}
                >
                    <div
                        className="fixed inset-0 z-[70]"
                        aria-modal="true"
                        aria-label={paradigm?.title ?? t('paradigms.moduleLabel')}
                    >
                        <div
                            className="absolute inset-0 bg-gray-950/25 backdrop-blur-[2px]"
                            onClick={onClose}
                        />
                        <div
                            className={`absolute inset-y-0 right-0 flex w-full max-w-[600px] flex-col bg-white shadow-2xl ring-1 ring-gray-200 transition-transform duration-200 dark:bg-gray-950 dark:ring-gray-800 ${
                                entered ? 'translate-x-0' : 'translate-x-full'
                            }`}
                        >
                            <header className="shrink-0 border-b border-gray-100 px-6 pb-4 pt-5 dark:border-gray-800">
                                <div className="flex min-w-0 items-center gap-2">
                                    <ParadigmGlyph className="shrink-0 text-[18px]" />
                                    {isLoading ? (
                                        <>
                                            <DialogPrimitive.Title className="sr-only">
                                                {t('paradigms.moduleLabel')}
                                            </DialogPrimitive.Title>
                                            <Skeleton className="h-5 w-56 max-w-[65%]" />
                                        </>
                                    ) : (
                                        <DialogPrimitive.Title asChild>
                                            <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-gray-950 dark:text-gray-100">
                                                {paradigm?.title ?? t('paradigms.peek.loadErrorTitle')}
                                            </h2>
                                        </DialogPrimitive.Title>
                                    )}
                                    <button
                                        ref={closeButtonRef}
                                        type="button"
                                        onClick={onClose}
                                        aria-label={t('paradigms.peek.close')}
                                        className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30 dark:hover:bg-gray-900 dark:hover:text-gray-200"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

                                {isLoading ? (
                                    <div className="mt-2 flex items-center gap-1.5">
                                        <Skeleton className="h-5 w-20 rounded-md" />
                                        <Skeleton className="h-5 w-16 rounded-full" />
                                        <Skeleton className="h-5 w-8 rounded-full" />
                                    </div>
                                ) : paradigm ? (
                                    <>
                                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                            <ParadigmKindBadge kind={paradigm.target_kind} />
                                            <ParadigmOriginBadge origin={paradigm.origin} />
                                            <span className="rounded-full bg-[var(--cs-paradigm-soft)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--cs-accent-text)]">
                                                v{versionNo}
                                            </span>
                                            {paradigm.visibility === 'public' ? (
                                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                                    {t('paradigms.filters.public')}
                                                </span>
                                            ) : null}
                                        </div>
                                        {paradigm.summary ? (
                                            <p className="mt-2.5 text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                                                {paradigm.summary}
                                            </p>
                                        ) : null}
                                    </>
                                ) : null}
                            </header>

                            <div className="flex-1 overflow-y-auto px-6 py-5">
                                {isLoading ? (
                                    <div className="space-y-3">
                                        <Skeleton className="h-5 w-2/5" />
                                        <Skeleton className="h-3.5 w-full" />
                                        <Skeleton className="h-3.5 w-11/12" />
                                        <Skeleton className="h-3.5 w-4/5" />
                                        <Skeleton className="mt-6 h-5 w-1/3" />
                                        <Skeleton className="h-3.5 w-full" />
                                        <Skeleton className="h-3.5 w-5/6" />
                                    </div>
                                ) : paradigmQuery.isError || versionsQuery.isError || !paradigm ? (
                                    <div className="flex min-h-48 flex-col items-center justify-center text-center">
                                        <AlertCircle className="h-8 w-8 text-red-500" />
                                        <h3 className="mt-3 text-sm font-semibold text-gray-950 dark:text-gray-100">
                                            {t('paradigms.peek.loadErrorTitle')}
                                        </h3>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="mt-4"
                                            onClick={retryParadigm}
                                        >
                                            {t('paradigms.actions.retry')}
                                        </Button>
                                    </div>
                                ) : (
                                    <ParadigmMarkdown
                                        markdown={paradigm.body_markdown}
                                        headingIdPrefix={headingIdPrefix}
                                        compact
                                        dedupeTitle={paradigm.title}
                                        className="text-[13px]"
                                    />
                                )}
                            </div>

                            <section className="border-t border-gray-100 px-6 py-4 dark:border-gray-800">
                                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-gray-400">
                                    ⇄ {t('paradigms.peek.linkedTitle')} ({assets.length})
                                </h3>
                                <div className="mt-2 space-y-1">
                                    {linkedAssetsQuery.isPending ? (
                                        <>
                                            <Skeleton className="h-9 w-full rounded-lg" />
                                            <Skeleton className="h-9 w-full rounded-lg" />
                                        </>
                                    ) : linkedAssetsQuery.isError ? (
                                        <div className="flex items-center gap-2 py-1 text-[12px] text-red-600">
                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                            <span className="min-w-0 flex-1">{t('paradigms.space.linksError')}</span>
                                            <button
                                                type="button"
                                                onClick={() => linkedAssetsQuery.refetch()}
                                                className="shrink-0 rounded-md px-2 py-1 font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
                                            >
                                                {t('paradigms.actions.retry')}
                                            </button>
                                        </div>
                                    ) : assets.length === 0 ? (
                                        <p className="py-1 text-[13px] text-gray-400">
                                            {t('paradigms.peek.linkedEmpty')}
                                        </p>
                                    ) : (
                                        assets.map((asset) => {
                                            const KindIcon = PARADIGM_KIND_ICONS[asset.link.asset_kind]
                                            return (
                                                <Link
                                                    key={asset.link.id}
                                                    href={asset.href}
                                                    onClick={onClose}
                                                    className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-gray-50 dark:hover:bg-gray-900"
                                                >
                                                    <KindIcon className="h-4 w-4 shrink-0 text-gray-400" />
                                                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-gray-800 dark:text-gray-200">
                                                        {asset.title}
                                                    </span>
                                                    <span className="shrink-0 text-[11px] text-gray-400">
                                                        {t(`paradigms.assetKind.${asset.link.asset_kind}`)}
                                                    </span>
                                                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                                                </Link>
                                            )
                                        })
                                    )}
                                </div>
                            </section>

                            {paradigm ? (
                                <footer className="flex shrink-0 items-center gap-2 border-t border-gray-100 px-6 py-3 dark:border-gray-800">
                                    <Button asChild variant="outline" size="sm">
                                        <Link
                                            href={`/paradigms/fuse?ids=${encodeURIComponent(paradigm.id)}`}
                                            onClick={onClose}
                                        >
                                            <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />
                                            {t('paradigms.peek.fuse')}
                                        </Link>
                                    </Button>
                                    <Button type="button" variant="outline" size="sm" onClick={exportMarkdown}>
                                        <Download className="mr-1.5 h-3.5 w-3.5" />
                                        {t('paradigms.peek.export')}
                                    </Button>
                                    {isOwner ? (
                                        <Button asChild size="sm" className="ml-auto">
                                            <Link href={`/paradigms/${paradigm.id}`} onClick={onClose}>
                                                {t('paradigms.peek.edit')}
                                            </Link>
                                        </Button>
                                    ) : null}
                                </footer>
                            ) : null}
                        </div>
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    )
}
