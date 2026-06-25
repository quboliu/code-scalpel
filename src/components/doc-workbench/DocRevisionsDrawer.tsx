'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, CopyPlus, History, Loader2, RotateCcw, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocCreationRevision } from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'

export interface DocRevisionsDrawerProps {
    documentId: string
    open: boolean
    onClose: () => void
    onRecovered?: (markdown: string) => void
}

type ActionState = {
    revisionId: string
    action: 'recover' | 'fork'
} | null

const CHANGE_KIND_CLASSES: Record<string, string> = {
    initial: 'border-blue-100 bg-blue-50 text-blue-700',
    manual: 'border-neutral-200 bg-neutral-50 text-neutral-700',
    agent_suggestion: 'border-violet-100 bg-violet-50 text-violet-700',
    agent_auto_apply: 'border-black/[0.08] bg-neutral-50 text-neutral-700',
    restore: 'border-emerald-100 bg-emerald-50 text-emerald-700',
}

function shortId(id: string) {
    return id.slice(0, 8)
}

function sortByNewest(revisions: DocCreationRevision[]) {
    return [...revisions].sort((a, b) => {
        const left = new Date(a.created_at).getTime()
        const right = new Date(b.created_at).getTime()
        return (Number.isFinite(right) ? right : 0) - (Number.isFinite(left) ? left : 0)
    })
}

function formatFriendlyDate(value: string, locale: Locale) {
    const date = new Date(value)
    const timestamp = date.getTime()
    if (!Number.isFinite(timestamp)) return value

    const now = Date.now()
    const diffSeconds = Math.round((timestamp - now) / 1000)
    const absSeconds = Math.abs(diffSeconds)
    const rtf = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { numeric: 'auto' })

    if (absSeconds < 60) return rtf.format(diffSeconds, 'second')
    if (absSeconds < 60 * 60) return rtf.format(Math.round(diffSeconds / 60), 'minute')
    if (absSeconds < 60 * 60 * 24) return rtf.format(Math.round(diffSeconds / (60 * 60)), 'hour')
    if (absSeconds < 60 * 60 * 24 * 7) return rtf.format(Math.round(diffSeconds / (60 * 60 * 24)), 'day')

    return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

export function DocRevisionsDrawer({ documentId, open, onClose, onRecovered }: DocRevisionsDrawerProps) {
    const { locale, t } = useI18n()
    const [revisions, setRevisions] = useState<DocCreationRevision[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [actionState, setActionState] = useState<ActionState>(null)
    const mountedRef = useRef(true)
    const loadSeqRef = useRef(0)

    useEffect(() => {
        mountedRef.current = true
        return () => {
            mountedRef.current = false
        }
    }, [])

    const loadRevisions = useCallback(async () => {
        if (!open || !documentId) return
        const seq = loadSeqRef.current + 1
        loadSeqRef.current = seq
        setLoading(true)
        setError(null)
        try {
            const res = await api.docCreation.listDraftRevisions(documentId)
            if (!mountedRef.current || loadSeqRef.current !== seq) return
            setRevisions(sortByNewest(res.revisions ?? []))
        } catch (e) {
            if (mountedRef.current && loadSeqRef.current === seq) {
                setError(e instanceof Error ? e.message : String(e))
            }
        } finally {
            if (mountedRef.current && loadSeqRef.current === seq) {
                setLoading(false)
            }
        }
    }, [documentId, open])

    useEffect(() => {
        if (!open) return
        setRevisions([])
        setActionState(null)
        void loadRevisions()
    }, [loadRevisions, open])

    if (!open) return null

    const busy = actionState !== null

    const recover = async (revision: DocCreationRevision) => {
        if (busy) return
        setActionState({ revisionId: revision.id, action: 'recover' })
        setError(null)
        try {
            const res = await api.docCreation.recoverDraft(documentId, { revision_id: revision.id })
            if (!mountedRef.current) return
            const markdown = res.document.markdown ?? res.current_revision?.markdown_snapshot ?? revision.markdown_snapshot
            onRecovered?.(markdown)
            onClose()
        } catch (e) {
            if (mountedRef.current) {
                setError(e instanceof Error ? e.message : String(e))
            }
        } finally {
            if (mountedRef.current) {
                setActionState(null)
            }
        }
    }

    const fork = async (revision: DocCreationRevision) => {
        if (busy) return
        setActionState({ revisionId: revision.id, action: 'fork' })
        setError(null)
        try {
            await api.docCreation.forkDraft(documentId, { revision_id: revision.id })
            if (!mountedRef.current) return
            toast.success(t('workbench.doc.revisions.forkDone'))
            onClose()
        } catch (e) {
            if (mountedRef.current) {
                setError(e instanceof Error ? e.message : String(e))
            }
        } finally {
            if (mountedRef.current) {
                setActionState(null)
            }
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onMouseDown={onClose}>
            <aside
                className="flex h-full w-full max-w-xl flex-col border-l border-black/10 bg-white shadow-xl"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                        <History className="h-4 w-4 text-blue-600" />
                        {t('workbench.doc.revisions.title')}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={t('workbench.doc.revisions.close')}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {error && (
                    <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="min-w-0 flex-1">
                            <p className="font-medium">{t('workbench.doc.revisions.loadFailed')}</p>
                            <p className="mt-0.5 break-words text-rose-600">{error}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => void loadRevisions()}
                            disabled={loading || busy}
                            className="shrink-0 rounded-md border border-rose-200 bg-white px-2 py-1 font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {t('workbench.doc.revisions.retry')}
                        </button>
                    </div>
                )}

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                    {loading ? (
                        <div className="flex h-full min-h-56 items-center justify-center text-sm text-neutral-400">
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {t('workbench.doc.revisions.loading')}
                        </div>
                    ) : revisions.length === 0 && !error ? (
                        <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
                            <History className="h-8 w-8 text-neutral-300" />
                            <p className="mt-3 text-sm font-medium text-neutral-700">{t('workbench.doc.revisions.emptyTitle')}</p>
                            <p className="mt-1 text-xs text-neutral-400">{t('workbench.doc.revisions.emptyHint')}</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {revisions.map((revision) => {
                                const actionForRevision = actionState?.revisionId === revision.id ? actionState.action : null
                                const labelKey = `workbench.doc.revisions.change.${revision.change_kind}`
                                const kindLabel = t(labelKey) === labelKey ? revision.change_kind : t(labelKey)
                                const className = CHANGE_KIND_CLASSES[revision.change_kind] ?? 'border-neutral-200 bg-neutral-50 text-neutral-700'

                                return (
                                    <article key={revision.id} className="rounded-xl border border-black/[0.08] bg-white p-4 shadow-sm">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${className}`}>
                                                        {kindLabel}
                                                    </span>
                                                    <time className="text-xs text-neutral-400" dateTime={revision.created_at}>
                                                        {formatFriendlyDate(revision.created_at, locale)}
                                                    </time>
                                                    <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-500">
                                                        {shortId(revision.id)}
                                                    </code>
                                                </div>
                                                <p className="mt-2 break-words text-sm text-neutral-800">
                                                    {revision.summary?.trim() || t('workbench.doc.revisions.summaryFallback')}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="mt-3 flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() => void recover(revision)}
                                                disabled={busy}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-400"
                                            >
                                                {actionForRevision === 'recover' ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <RotateCcw className="h-3.5 w-3.5" />
                                                )}
                                                {t(actionForRevision === 'recover' ? 'workbench.doc.revisions.recovering' : 'workbench.doc.revisions.recover')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void fork(revision)}
                                                disabled={busy}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:border-neutral-100 disabled:text-neutral-300"
                                            >
                                                {actionForRevision === 'fork' ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <CopyPlus className="h-3.5 w-3.5" />
                                                )}
                                                {t(actionForRevision === 'fork' ? 'workbench.doc.revisions.forking' : 'workbench.doc.revisions.fork')}
                                            </button>
                                        </div>
                                    </article>
                                )
                            })}
                        </div>
                    )}
                </div>

                <div className="border-t border-black/[0.06] px-5 py-3">
                    <div className="flex items-center gap-2 text-xs text-neutral-400">
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        {t('workbench.doc.revisions.latestFirst')}
                    </div>
                </div>
            </aside>
        </div>
    )
}

export default DocRevisionsDrawer
