'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, Check, FileText, Loader2, Pencil, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { TagInput } from '@/components/doc-collection/TagInput'
import { DocSideModules } from '@/components/doc-collection/DocSideModules'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useAuthStore } from '@/stores/useAuthStore'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'

// Monaco-based markdown source editor; SSR-incompatible.
const MarkdownSourceEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownSourceEditor').then((m) => m.MarkdownSourceEditor),
    { ssr: false, loading: () => <CardSkeleton className="h-[70vh]" /> }
)

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
type ViewMode = 'read' | 'edit'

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

    // Task 202605240500-doc-collections-pr2 PR2c: AI auto-tag
    // 调 LLM 抽 3-5 个核心标签，合并到 document.tags（auto namespace）。
    // 调用后台 query 会自动刷新文档（含新 tags）+ tag bar 元数据。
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
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="container mx-auto px-4 py-6">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-gray-100 pb-4 dark:border-gray-800">
                        <div className="h-4 w-28 animate-pulse rounded bg-neutral-100" />
                        <div className="h-9 w-80 max-w-full animate-pulse rounded bg-neutral-100" />
                        <div className="h-4 w-72 max-w-full animate-pulse rounded bg-neutral-100" />
                    </div>
                    <CardSkeleton className="h-[70vh]" />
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
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '返回文章' : 'Back to articles'}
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
    const backToArticles = locale === 'zh' ? '文章' : 'Articles'

    // Studio task 202606010014：公共库点开会命中此页。非 owner（含匿名命中的
    // 已发布快照）渲染纯只读视图——隐藏编辑切换/标题输入/标签编辑/AI 建议/Agent
    // 模块（这些写操作后端本就 403，前端不再呈现入口）。owner 走下方完整编辑器。
    const isOwner = !!currentUserId && doc.owner_id === currentUserId
    if (!isOwner) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="container mx-auto px-4 py-6">
                <div className="space-y-5">
                    <header className="flex flex-col gap-3 border-b border-gray-100 pb-4 dark:border-gray-800 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                            <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                                <h1 className="truncate text-xl font-semibold text-gray-950 dark:text-gray-100">{doc.title}</h1>
                                <Tag label={locale === 'zh' ? '只读' : 'Read-only'} variant="neutral" />
                            </div>
                            <p className="mt-1 text-sm text-gray-500">{documentMeta}</p>
                        </div>
                        <div className="flex shrink-0 items-center justify-end">
                            <Link
                                href="/doc-collections"
                                className="btn rounded-full"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '公共文章库' : 'Public Articles'}
                            </Link>
                        </div>
                    </header>

                    {(doc.tags || []).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {(doc.tags || []).map((tg) => (
                                <Tag key={tg} label={`#${tg}`} variant="category" value={tg} />
                            ))}
                        </div>
                    )}

                    {readMarkdown ? (
                        <MarkdownView
                            markdown={readMarkdown}
                            theme="things"
                            className="rounded-lg border border-gray-100 bg-white px-8 py-8 shadow-sm dark:border-gray-800 dark:bg-gray-950"
                        />
                    ) : (
                        <EmptyState
                            icon={<BookOpen className="h-10 w-10" />}
                            title={locale === 'zh' ? '文档暂无内容' : 'This document is empty'}
                            description={locale === 'zh' ? '作者还没有发布正文内容。' : 'The author has not published body content yet.'}
                        />
                    )}
                </div>
            </div>
            </main>
        )
    }

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
        <div className="container mx-auto px-4 py-6">
            <div className="space-y-5">
                <header className="flex flex-col gap-3 border-b border-gray-100 pb-4 dark:border-gray-800 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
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
                                className="min-w-[12rem] flex-1 border-none bg-transparent p-0 text-xl font-semibold text-gray-950 outline-none placeholder:text-gray-400 dark:text-gray-100"
                            />
                            <Tag label={doc.visibility === 'public' ? (locale === 'zh' ? '公开' : 'Public') : (locale === 'zh' ? '私有' : 'Private')} variant="neutral" />
                        </div>
                        <p className="mt-1 text-sm text-gray-500">{documentMeta}</p>
                    </div>
                    <div className="flex shrink-0 items-center lg:justify-end">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Link
                                href="/doc-collections"
                                className="btn rounded-full"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {backToArticles}
                            </Link>
                            <div className="inline-flex h-8 shrink-0 items-center rounded-full border border-gray-200 bg-white p-0.5 text-gray-500 dark:border-gray-700 dark:bg-gray-950">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('read')}
                                    className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors ${viewMode === 'read' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100'}`}
                                >
                                    <BookOpen className="h-3 w-3" />
                                    {locale === 'zh' ? '阅读' : 'Read'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('edit')}
                                    className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors ${viewMode === 'edit' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100'}`}
                                >
                                    <Pencil className="h-3 w-3" />
                                    {locale === 'zh' ? '编辑' : 'Edit'}
                                </button>
                            </div>
                            <div className="inline-flex h-8 min-w-[86px] items-center justify-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 text-xs text-gray-500 dark:border-gray-700 dark:bg-gray-950">
                                {saveStatus === 'saving' && (
                                    <>
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        {locale === 'zh' ? '保存中' : 'Saving'}
                                    </>
                                )}
                                {saveStatus === 'saved' && (
                                    <>
                                        <Check className="h-3 w-3 text-emerald-600" />
                                        {locale === 'zh' ? '已保存' : 'Saved'}
                                    </>
                                )}
                                {saveStatus === 'error' && (
                                    <span className="text-destructive">{locale === 'zh' ? '保存失败' : 'Save failed'}</span>
                                )}
                                {saveStatus === 'idle' && (locale === 'zh' ? '就绪' : 'Ready')}
                            </div>
                        </div>
                    </div>
                </header>

                <div className="flex items-start gap-2 rounded-lg border border-gray-100 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-950">
                    <div className="min-w-0 flex-1">
                        <TagInput
                            value={doc.tags || []}
                            onChange={(tags) => {
                                setSaveStatus('saving')
                                saveMutation.mutate({ tags })
                            }}
                            placeholder={locale === 'zh' ? '新增标签，回车确认' : 'Add tag, press Enter'}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => autoTagMutation.mutate()}
                        disabled={autoTagMutation.isPending || !doc.markdown?.trim()}
                        className="btn h-9 rounded-full disabled:cursor-not-allowed disabled:opacity-50"
                        title={
                            !doc.markdown?.trim()
                                ? locale === 'zh' ? '请先写入正文' : 'Write some content first'
                                : locale === 'zh' ? 'AI 抽取 3-5 个核心标签' : 'AI suggests 3-5 tags'
                        }
                    >
                        {autoTagMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Sparkles className="h-3.5 w-3.5 text-neutral-500" />
                        )}
                        {locale === 'zh' ? 'AI 建议' : 'AI suggest'}
                    </button>
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                    <div className="min-w-0">
                        {viewMode === 'read' ? (
                            <div>
                                {readMarkdown ? (
                                    <MarkdownView
                                        markdown={readMarkdown}
                                        theme="things"
                                        className="rounded-lg border border-gray-100 bg-white px-8 py-8 shadow-sm dark:border-gray-800 dark:bg-gray-950"
                                    />
                                ) : (
                                    <EmptyState
                                        icon={<BookOpen className="h-10 w-10" />}
                                        title={locale === 'zh' ? '文档暂无内容' : 'This document is empty'}
                                        description={locale === 'zh' ? '切换到编辑模式开始撰写。' : 'Switch to edit mode to start writing.'}
                                        action={
                                            <button
                                                type="button"
                                                onClick={() => setViewMode('edit')}
                                                className="inline-flex h-8 items-center rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                                            >
                                                {locale === 'zh' ? '开始撰写' : 'Start writing'}
                                            </button>
                                        }
                                    />
                                )}
                            </div>
                        ) : (
                            <MarkdownSourceEditor
                                documentId={doc.id}
                                initialValue={doc.markdown || ''}
                                onChange={handleEditorChange}
                                onSave={handleEditorSave}
                            />
                        )}
                    </div>

                    <DocSideModules
                        framework={doc.framework}
                        attachments={doc.attachments}
                        locale={locale}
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
                </div>
            </div>
        </div>
        </main>
    )
}
