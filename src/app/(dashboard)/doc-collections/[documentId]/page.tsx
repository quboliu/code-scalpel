'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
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

export default function DocumentDetailPage() {
    const { locale } = useI18n()
    const params = useParams()
    const documentId = params.documentId as string
    const queryClient = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [titleDraft, setTitleDraft] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<ViewMode>('read')
    const [liveMarkdown, setLiveMarkdown] = useState<string | null>(null)

    const documentQuery = useQuery({
        queryKey: ['document', documentId],
        queryFn: () => api.documents.get(documentId),
    })

    const saveMutation = useMutation({
        mutationFn: (data: { title?: string; markdown?: string; tags?: string[]; framework?: string; attachments?: Record<string, unknown> }) =>
            api.documents.update(documentId, data),
        onSuccess: () => {
            setSaveStatus('saved')
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            queryClient.invalidateQueries({ queryKey: ['document', documentId] })
            setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 2000)
        },
        onError: () => {
            setSaveStatus('error')
            toast.error(locale === 'zh' ? '保存失败' : 'Save failed')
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

    const handleTitleBlur = useCallback(() => {
        if (titleDraft !== null && titleDraft !== documentQuery.data?.title && titleDraft.trim()) {
            setSaveStatus('saving')
            saveMutation.mutate({ title: titleDraft.trim() })
        }
        setTitleDraft(null)
    }, [titleDraft, documentQuery.data?.title, saveMutation])

    if (documentQuery.isLoading) {
        return (
            <main className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white dark:bg-gray-950">
                <div className="flex h-full min-h-0 flex-col">
                    <div className="h-14 shrink-0 border-b border-gray-100 px-5 py-3 dark:border-gray-800">
                        <div className="h-5 w-64 animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                    </div>
                    <div className="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)_360px] gap-px bg-gray-100 dark:bg-gray-800">
                        <CardSkeleton className="h-full rounded-none" />
                        <CardSkeleton className="h-full rounded-none" />
                        <CardSkeleton className="h-full rounded-none" />
                    </div>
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

    return (
        <DocumentReaderWorkspace
            doc={doc}
            markdown={readMarkdown}
            locale={locale}
            isOwner={isOwner}
            documentMeta={documentMeta}
            viewMode={isOwner ? viewMode : 'read'}
            onViewModeChange={setViewMode}
            titleNode={
                isOwner ? (
                    <input
                        value={titleDraft !== null ? titleDraft : doc.title}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onBlur={handleTitleBlur}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault()
                                ;(e.target as HTMLInputElement).blur()
                            }
                        }}
                        placeholder={locale === 'zh' ? '无标题' : 'Untitled'}
                        className="min-w-0 flex-1 border-none bg-transparent p-0 text-[16px] font-semibold leading-6 text-gray-950 outline-none placeholder:text-gray-400 dark:text-gray-100"
                    />
                ) : (
                    <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold leading-6 text-gray-950 dark:text-gray-100">
                        {doc.title}
                    </h1>
                )
            }
            headerControls={
                <>
                    <Link href="/doc-collections" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:hover:text-gray-100">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '文档库' : 'Articles'}
                    </Link>
                    {isOwner ? (
                        <ViewModeSwitch value={viewMode} onChange={setViewMode} locale={locale} />
                    ) : (
                        <Tag label={locale === 'zh' ? '只读' : 'Read-only'} variant="neutral" />
                    )}
                    {isOwner ? <SaveStatusPill status={saveStatus} locale={locale} /> : null}
                </>
            }
            headerStrip={<ParadigmSoulStrip assetKind="document" assetId={documentId} variant="compact" />}
            rightTitle={isOwner ? (locale === 'zh' ? '功能' : 'Tools') : (locale === 'zh' ? '信息' : 'Info')}
            rightMeta={isOwner ? countModules(doc) : (doc.tags || []).length}
            rightRail={
                isOwner ? (
                    <OwnerDocumentRail
                        doc={doc}
                        locale={locale}
                        autoTagPending={autoTagMutation.isPending}
                        onAutoTag={() => autoTagMutation.mutate()}
                        onUpdate={(data) => {
                            setSaveStatus('saving')
                            saveMutation.mutate(data)
                        }}
                        onRunExtraction={async (type) => {
                            setSaveStatus('saving')
                            try {
                                await api.documents.runExtraction(documentId, type)
                                await queryClient.invalidateQueries({ queryKey: ['document', documentId] })
                                setSaveStatus('saved')
                                setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 2000)
                            } catch (err) {
                                setSaveStatus('error')
                                toast.error(locale === 'zh' ? 'Agent 运行失败' : 'Agent run failed')
                                throw err
                            }
                        }}
                    />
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
    )
}
