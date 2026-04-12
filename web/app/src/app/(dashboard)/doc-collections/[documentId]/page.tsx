'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Eye, Loader2, Pencil, SplitSquareHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { TagInput } from '@/components/doc-collection/TagInput'
import { AttachmentsDrawer } from '@/components/doc-collection/AttachmentsDrawer'

// Monaco-based markdown source editor; SSR-incompatible.
const MarkdownSourceEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownSourceEditor').then((m) => m.MarkdownSourceEditor),
    { ssr: false, loading: () => <Skeleton className="h-[70vh] rounded-lg" /> }
)

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
type ViewMode = 'edit' | 'preview' | 'split'

const PROSE_CLASS =
    'prose prose-neutral max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-table:my-4 prose-th:border prose-th:border-border prose-th:bg-muted prose-th:px-3 prose-th:py-2 prose-th:text-left prose-td:border prose-td:border-border prose-td:px-3 prose-td:py-2 prose-pre:bg-muted prose-pre:text-foreground prose-code:before:content-none prose-code:after:content-none prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:font-normal prose-img:rounded-lg prose-blockquote:border-l-4 prose-blockquote:border-foreground/20'

export default function DocumentEditPage() {
    const { locale } = useI18n()
    const params = useParams()
    const documentId = params.documentId as string
    const queryClient = useQueryClient()
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [titleDraft, setTitleDraft] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<ViewMode>('split')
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

    const previewMarkdown = liveMarkdown ?? documentQuery.data?.markdown ?? ''

    const handleTitleBlur = useCallback(() => {
        if (titleDraft !== null && titleDraft !== documentQuery.data?.title && titleDraft.trim()) {
            setSaveStatus('saving')
            saveMutation.mutate({ title: titleDraft.trim() })
        }
        setTitleDraft(null)
    }, [titleDraft, documentQuery.data?.title, saveMutation])

    if (documentQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-80" />
                <Skeleton className="h-[70vh] rounded-lg" />
            </div>
        )
    }

    if (!documentQuery.data) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {locale === 'zh' ? '文档未找到' : 'Document not found'}
            </div>
        )
    }

    const doc = documentQuery.data

    return (
        <div className="mx-auto max-w-6xl space-y-4 p-6">
            <div className="flex items-center justify-between">
                <Link
                    href="/doc-collections"
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {locale === 'zh' ? '文档集' : 'Documents'}
                </Link>
                <div className="flex items-center gap-3">
                    <div className="flex overflow-hidden rounded-md border border-border">
                        <button
                            onClick={() => setViewMode('edit')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'edit' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            title={locale === 'zh' ? '源码' : 'Source'}
                        >
                            <Pencil className="h-3 w-3" />
                            {locale === 'zh' ? '源码' : 'Source'}
                        </button>
                        <button
                            onClick={() => setViewMode('split')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'split' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            title={locale === 'zh' ? '分屏' : 'Split'}
                        >
                            <SplitSquareHorizontal className="h-3 w-3" />
                            {locale === 'zh' ? '分屏' : 'Split'}
                        </button>
                        <button
                            onClick={() => setViewMode('preview')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'preview' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            title={locale === 'zh' ? '预览' : 'Preview'}
                        >
                            <Eye className="h-3 w-3" />
                            {locale === 'zh' ? '预览' : 'Preview'}
                        </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {saveStatus === 'saving' && (
                            <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                {locale === 'zh' ? '保存中...' : 'Saving...'}
                            </>
                        )}
                        {saveStatus === 'saved' && (
                            <>
                                <Check className="h-3 w-3 text-green-500" />
                                {locale === 'zh' ? '已保存' : 'Saved'}
                            </>
                        )}
                        {saveStatus === 'error' && (
                            <span className="text-destructive">{locale === 'zh' ? '保存失败' : 'Save failed'}</span>
                        )}
                    </div>
                </div>
            </div>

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
                className="w-full border-none bg-transparent px-0 text-3xl font-bold text-foreground outline-none placeholder:text-muted-foreground/40"
            />

            <TagInput
                value={doc.tags || []}
                onChange={(tags) => {
                    setSaveStatus('saving')
                    saveMutation.mutate({ tags })
                }}
                placeholder={locale === 'zh' ? '新增标签，回车确认' : 'Add tag, press Enter'}
            />

            {viewMode === 'edit' && (
                <MarkdownSourceEditor
                    documentId={doc.id}
                    initialValue={doc.markdown || ''}
                    onChange={handleEditorChange}
                    onSave={handleEditorSave}
                />
            )}

            {viewMode === 'preview' && (
                <div className="min-h-[70vh] rounded-lg border border-border bg-background px-8 py-6">
                    {previewMarkdown ? (
                        <article className={PROSE_CLASS}>
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{previewMarkdown}</ReactMarkdown>
                        </article>
                    ) : (
                        <p className="py-12 text-center text-sm text-muted-foreground/60">
                            {locale === 'zh' ? '暂无内容可预览' : 'Nothing to preview'}
                        </p>
                    )}
                </div>
            )}

            {viewMode === 'split' && (
                <div className="grid gap-3 lg:grid-cols-2">
                    <MarkdownSourceEditor
                        documentId={doc.id}
                        initialValue={doc.markdown || ''}
                        onChange={handleEditorChange}
                        onSave={handleEditorSave}
                    />
                    <div className="max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-background px-8 py-6">
                        {previewMarkdown ? (
                            <article className={PROSE_CLASS}>
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>{previewMarkdown}</ReactMarkdown>
                            </article>
                        ) : (
                            <p className="py-12 text-center text-sm text-muted-foreground/60">
                                {locale === 'zh' ? '暂无内容可预览' : 'Nothing to preview'}
                            </p>
                        )}
                    </div>
                </div>
            )}

            <AttachmentsDrawer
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
    )
}
