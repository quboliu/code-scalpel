'use client'

import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText, Loader2, Pencil, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'
import { countModules, type SaveStatus, type ViewMode } from './_components/document-detail-model'
import { DocumentReaderWorkspace } from './_components/document-reader-workspace'
import { SaveStatusPill, ViewModeSwitch } from './_components/document-header-controls'
import { OwnerDocumentRail, ReadOnlyDocumentRail } from './_components/document-rails'

const MarkdownSourceEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownSourceEditor').then((m) => m.MarkdownSourceEditor),
    { ssr: false, loading: () => <CardSkeleton className="h-[70vh]" /> }
)

type ExtractionType = 'structure' | 'format' | 'reasoning'
type PendingNavigation = { kind: 'view'; mode: ViewMode } | { kind: 'leave'; href: string }

export default function DocumentDetailPage() {
    const { locale, t } = useI18n()
    const router = useRouter()
    const params = useParams()
    const documentId = params.documentId as string
    const queryClient = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [savedAt, setSavedAt] = useState<number | null>(null)
    const [failedRetry, setFailedRetry] = useState<(() => void) | null>(null)
    const [titleDraft, setTitleDraft] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<ViewMode>('read')
    const [liveMarkdown, setLiveMarkdown] = useState<string | null>(null)
    const [savedMarkdown, setSavedMarkdown] = useState<string | null>(null)
    const [extraction, setExtraction] = useState<{ type: ExtractionType; status: 'running' | 'failed' } | null>(null)
    const [pendingNav, setPendingNav] = useState<PendingNavigation | null>(null)
    const [pendingNavSaving, setPendingNavSaving] = useState(false)

    const documentQuery = useQuery({
        queryKey: ['document', documentId],
        queryFn: () => api.documents.get(documentId),
    })

    const saveMutation = useMutation({
        mutationFn: (data: { title?: string; markdown?: string; tags?: string[]; framework?: string; attachments?: Record<string, unknown> }) =>
            api.documents.update(documentId, data),
        onSuccess: (_result, variables) => {
            setSaveStatus('saved')
            setSavedAt(Date.now())
            setFailedRetry(null)
            if (typeof variables.markdown === 'string') setSavedMarkdown(variables.markdown)
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            queryClient.invalidateQueries({ queryKey: ['document', documentId] })
        },
        onError: (_err, variables) => {
            setSaveStatus('error')
            // error 态可真实重试：重放本次失败的 payload。
            setFailedRetry(() => () => {
                setSaveStatus('saving')
                saveMutation.mutate(variables)
            })
            toast.error(t('docReader.saveFailed'))
        },
    })

    const handleEditorSave = useCallback(
        async (markdown: string) => {
            setSaveStatus('saving')
            await saveMutation.mutateAsync({ markdown })
        },
        [saveMutation]
    )

    const handleEditorChange = useCallback((markdown: string) => {
        setLiveMarkdown(markdown)
    }, [])

    const autoTagMutation = useMutation({
        mutationFn: () => api.documents.runAutoTag(documentId),
        onSuccess: ({ tags }) => {
            queryClient.invalidateQueries({ queryKey: ['document', documentId] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            toast.success(
                locale === 'zh' ? `AI 已建议 ${tags.length} 个标签` : `AI suggested ${tags.length} tags`,
            )
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : 'Failed')
        },
    })

    // 标题显式提交：Enter / 失焦且 dirty 时保存；Esc 还原（draft 置空，不触发写请求）。
    const commitTitle = useCallback(
        (draft: string | null) => {
            setTitleDraft(null)
            if (draft === null) return
            const trimmed = draft.trim()
            if (!trimmed || trimmed === documentQuery.data?.title) return
            setSaveStatus('saving')
            saveMutation.mutate(
                { title: trimmed },
                { onSuccess: () => toast.success(t('docReader.titleSaved')) },
            )
        },
        [documentQuery.data?.title, saveMutation, t],
    )

    const runExtraction = useCallback(
        async (type: ExtractionType) => {
            // 防重复：已有在途抽取时忽略新的触发。
            if (extraction?.status === 'running') return
            setExtraction({ type, status: 'running' })
            setSaveStatus('saving')
            try {
                await api.documents.runExtraction(documentId, type)
                await queryClient.invalidateQueries({ queryKey: ['document', documentId] })
                setExtraction(null)
                setSaveStatus('saved')
                setSavedAt(Date.now())
                setFailedRetry(null)
            } catch (err) {
                setExtraction({ type, status: 'failed' })
                setSaveStatus('error')
                setFailedRetry(() => () => {
                    void runExtraction(type).catch(() => {})
                })
                toast.error(t('docReader.extractionFailed'))
                throw err
            }
        },
        [extraction, documentId, queryClient, t],
    )

    // Monaco dirty 判定：编辑缓冲与最近一次已保存（或初始加载）正文比对。
    const savedBaseline = savedMarkdown ?? documentQuery.data?.markdown ?? ''
    const isDirty = liveMarkdown !== null && liveMarkdown !== savedBaseline

    // 硬导航（关闭标签页/刷新）兜底：浏览器原生 beforeunload 提示。
    useEffect(() => {
        if (!isDirty) return
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault()
        }
        window.addEventListener('beforeunload', handleBeforeUnload)
        return () => window.removeEventListener('beforeunload', handleBeforeUnload)
    }, [isDirty])

    if (documentQuery.isLoading) {
        return (
            <main aria-busy="true" className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white dark:bg-gray-950">
                <span className="sr-only">{t('docReader.loading')}</span>
                <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-gray-100 px-5 py-3 dark:border-gray-800">
                    <div className="h-5 w-64 animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                    <div className="h-8 w-56 animate-pulse rounded-lg bg-neutral-100 dark:bg-gray-800" />
                </div>
                <div className="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)_360px] gap-px bg-gray-100 dark:bg-gray-800">
                    <CardSkeleton className="h-full rounded-none" />
                    <div className="flex min-h-0 flex-col bg-white dark:bg-gray-950">
                        <div className="h-11 shrink-0 border-b border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950" />
                        <div className="mx-auto w-full max-w-[820px] space-y-4 px-5 py-8">
                            <div className="h-7 w-2/3 animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                            <div className="h-4 w-full animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                            <div className="h-4 w-full animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                            <div className="h-4 w-5/6 animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                            <div className="h-4 w-full animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                            <div className="h-4 w-3/5 animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                        </div>
                    </div>
                    <CardSkeleton className="h-full rounded-none" />
                </div>
            </main>
        )
    }

    if (!documentQuery.data) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
                <div className="container mx-auto px-4 py-6">
                    <EmptyState
                        icon={<FileText className="h-10 w-10" />}
                        title={locale === 'zh' ? '文档未找到' : 'Document not found'}
                        description={locale === 'zh' ? '该文档可能已被删除，或你没有访问权限。' : 'The document may have been deleted, or you may not have access.'}
                        action={
                            <Link
                                href="/doc-collections"
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '返回文档库' : 'Back to articles'}
                            </Link>
                        }
                    />
                </div>
            </main>
        )
    }

    const doc = documentQuery.data
    const readMarkdown = liveMarkdown ?? doc.markdown ?? ''
    const documentMeta = `${locale === 'zh' ? '更新于' : 'Updated'} ${formatDate(doc.updated_at, locale)} · ${doc.word_count} ${locale === 'zh' ? '字' : 'words'}`
    const isOwner = !!currentUserId && doc.owner_id === currentUserId

    // 软导航守卫：edit 态有未保存正文时，切换视图/返回列表前先经 ConfirmDialog 保存。
    const requestViewModeChange = (mode: ViewMode) => {
        if (mode === viewMode) return
        if (viewMode === 'edit' && isDirty) {
            setPendingNav({ kind: 'view', mode })
            return
        }
        setViewMode(mode)
    }

    const handleBackClick = (event: MouseEvent<HTMLAnchorElement>) => {
        if (!isDirty) return
        event.preventDefault()
        setPendingNav({ kind: 'leave', href: '/doc-collections' })
    }

    const handleUnsavedConfirm = async () => {
        if (!pendingNav || liveMarkdown === null) return
        setPendingNavSaving(true)
        try {
            await saveMutation.mutateAsync({ markdown: liveMarkdown })
            const target = pendingNav
            setPendingNav(null)
            if (target.kind === 'view') setViewMode(target.mode)
            else router.push(target.href)
        } catch {
            // mutation onError 已呈现 pill error + toast；对话框保持打开，可重试或取消。
        } finally {
            setPendingNavSaving(false)
        }
    }

    return (
        <>
            <DocumentReaderWorkspace
                doc={doc}
                markdown={readMarkdown}
                locale={locale}
                isOwner={isOwner}
                documentMeta={documentMeta}
                viewMode={isOwner ? viewMode : 'read'}
                onViewModeChange={requestViewModeChange}
                titleNode={
                    isOwner ? (
                        <div className="group flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 transition-colors hover:border-gray-200 focus-within:border-gray-300 focus-within:ring-2 focus-within:ring-gray-100 dark:hover:border-gray-700 dark:focus-within:border-gray-600 dark:focus-within:ring-gray-800">
                            <input
                                value={titleDraft !== null ? titleDraft : doc.title}
                                onChange={(e) => setTitleDraft(e.target.value)}
                                onBlur={() => commitTitle(titleDraft)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault()
                                        commitTitle(titleDraft)
                                        ;(e.target as HTMLInputElement).blur()
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault()
                                        setTitleDraft(null)
                                        ;(e.target as HTMLInputElement).blur()
                                    }
                                }}
                                placeholder={locale === 'zh' ? '无标题' : 'Untitled'}
                                aria-label={t('docReader.titleInputLabel')}
                                title={t('docReader.titleInputHint')}
                                className="min-w-0 flex-1 border-none bg-transparent p-0 text-[16px] font-semibold leading-6 text-gray-950 outline-none placeholder:text-gray-400 dark:text-gray-100"
                            />
                            <Pencil
                                className="h-3.5 w-3.5 shrink-0 text-gray-300 transition-colors group-hover:text-gray-400 dark:text-gray-600 dark:group-hover:text-gray-500"
                                aria-hidden="true"
                            />
                        </div>
                    ) : (
                        <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold leading-6 text-gray-950 dark:text-gray-100">
                            {doc.title}
                        </h1>
                    )
                }
                headerControls={
                    <>
                        <Link
                            href="/doc-collections"
                            onClick={handleBackClick}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:hover:text-gray-100"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '文档库' : 'Articles'}
                        </Link>
                        {isOwner ? (
                            <ViewModeSwitch value={viewMode} onChange={requestViewModeChange} />
                        ) : (
                            <Tag label={locale === 'zh' ? '只读' : 'Read-only'} variant="neutral" />
                        )}
                        {isOwner ? <SaveStatusPill status={saveStatus} savedAt={savedAt} onRetry={failedRetry} /> : null}
                    </>
                }
                headerStrip={<ParadigmSoulStrip assetKind="document" assetId={documentId} variant="compact" />}
                rightTitle={isOwner ? (locale === 'zh' ? '功能' : 'Tools') : (locale === 'zh' ? '信息' : 'Info')}
                rightMeta={isOwner ? countModules(doc) : (doc.tags || []).length}
                rightRail={
                    isOwner ? (
                        <div className="space-y-3">
                            {extraction ? (
                                <div
                                    role="status"
                                    aria-live="polite"
                                    className={cn(
                                        'flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] leading-4',
                                        extraction.status === 'running'
                                            ? 'border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300'
                                            : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400',
                                    )}
                                >
                                    {extraction.status === 'running' ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                                            <span>{t('docReader.extractionRunning')}</span>
                                        </>
                                    ) : (
                                        <>
                                            <span className="min-w-0 flex-1">{t('docReader.extractionFailed')}</span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    void runExtraction(extraction.type).catch(() => {})
                                                }}
                                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-300 bg-white px-2 py-0.5 font-medium text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-950"
                                            >
                                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                                {t('docReader.retry')}
                                            </button>
                                        </>
                                    )}
                                </div>
                            ) : null}
                            <OwnerDocumentRail
                                doc={doc}
                                locale={locale}
                                autoTagPending={autoTagMutation.isPending}
                                onAutoTag={() => autoTagMutation.mutate()}
                                onUpdate={(data) => {
                                    setSaveStatus('saving')
                                    saveMutation.mutate(data)
                                }}
                                onRunExtraction={runExtraction}
                            />
                        </div>
                    ) : (
                        <ReadOnlyDocumentRail doc={doc} locale={locale} />
                    )
                }
                editContent={
                    <div className="h-full min-h-0 overflow-hidden bg-white p-4 dark:bg-gray-950">
                        <MarkdownSourceEditor
                            documentId={doc.id}
                            initialValue={doc.markdown || ''}
                            onChange={handleEditorChange}
                            onSave={handleEditorSave}
                            height="calc(100vh - 11rem)"
                        />
                    </div>
                }
                emptyAction={
                    isOwner ? (
                        <button
                            type="button"
                            onClick={() => setViewMode('edit')}
                            className="inline-flex h-8 items-center rounded-lg border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            {locale === 'zh' ? '开始撰写' : 'Start writing'}
                        </button>
                    ) : undefined
                }
            />
            <ConfirmDialog
                open={pendingNav !== null}
                title={t('docReader.unsavedTitle')}
                description={t('docReader.unsavedDescription')}
                confirmLabel={t('docReader.saveAndContinue')}
                cancelLabel={t('docReader.keepEditing')}
                pending={pendingNavSaving}
                onConfirm={() => {
                    void handleUnsavedConfirm()
                }}
                onCancel={() => setPendingNav(null)}
            />
        </>
    )
}
