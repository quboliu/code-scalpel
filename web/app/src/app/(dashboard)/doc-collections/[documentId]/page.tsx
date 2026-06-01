'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, Check, Loader2, Pencil, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { TagInput } from '@/components/doc-collection/TagInput'
import { DocSideModules } from '@/components/doc-collection/DocSideModules'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useAuthStore } from '@/stores/useAuthStore'
import { tagColor } from '@/lib/tag-color'

// Monaco-based markdown source editor; SSR-incompatible.
const MarkdownSourceEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownSourceEditor').then((m) => m.MarkdownSourceEditor),
    { ssr: false, loading: () => <Skeleton className="h-[70vh] rounded-lg" /> }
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
            <div className="space-y-4 p-6">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-80" />
                <Skeleton className="h-[70vh] rounded-lg" />
            </div>
        )
    }

    if (!documentQuery.data) {
        return (
            <div className="m-6 rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {locale === 'zh' ? '文档未找到' : 'Document not found'}
            </div>
        )
    }

    const doc = documentQuery.data
    const readMarkdown = liveMarkdown ?? doc.markdown ?? ''

    // Studio task 202606010014：公共库点开会命中此页。非 owner（含匿名命中的
    // 已发布快照）渲染纯只读视图——隐藏编辑切换/标题输入/标签编辑/AI 建议/Agent
    // 模块（这些写操作后端本就 403，前端不再呈现入口）。owner 走下方完整编辑器。
    const isOwner = !!currentUserId && doc.created_by === currentUserId
    if (!isOwner) {
        return (
            <div className="mx-auto max-w-[1280px] space-y-4 p-6">
                <div className="flex items-center justify-between">
                    <Link
                        href="/doc-collections"
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '公共文章库' : 'Public Articles'}
                    </Link>
                    <span className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-0.5 text-[11px] text-muted-foreground">
                        <BookOpen className="h-3 w-3" />
                        {locale === 'zh' ? '只读' : 'Read-only'}
                    </span>
                </div>

                <h1 className="text-3xl font-bold text-foreground">{doc.title}</h1>

                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{locale === 'zh' ? '更新于 ' : 'Updated '}{formatDate(doc.updated_at, locale)}</span>
                    <span>·</span>
                    <span>{doc.word_count} {locale === 'zh' ? '字' : 'words'}</span>
                </div>

                {(doc.tags || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {(doc.tags || []).map((tg) => {
                            const c = tagColor(tg)
                            return (
                                <span
                                    key={tg}
                                    className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                                    style={{ backgroundColor: c.bg, color: c.fg, border: `1px solid ${c.border}` }}
                                >
                                    #{tg}
                                </span>
                            )
                        })}
                    </div>
                )}

                {readMarkdown ? (
                    <MarkdownView
                        markdown={readMarkdown}
                        theme="things"
                        className="rounded-xl border border-border bg-background px-8 py-8 shadow-sm"
                    />
                ) : (
                    <div className="rounded-xl border border-border bg-background py-16 text-center text-sm text-muted-foreground/60">
                        {locale === 'zh' ? '文档暂无内容' : 'This document is empty'}
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="mx-auto max-w-[1280px] space-y-4 p-6">
            {/* Breadcrumb + toolbar */}
            <div className="flex items-center justify-between">
                <Link
                    href="/doc-collections"
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {locale === 'zh' ? '文章' : 'Articles'}
                </Link>
                <div className="flex items-center gap-3">
                    <div className="flex overflow-hidden rounded-md border border-border">
                        <button
                            onClick={() => setViewMode('read')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'read' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                        >
                            <BookOpen className="h-3 w-3" />
                            {locale === 'zh' ? '阅读' : 'Read'}
                        </button>
                        <button
                            onClick={() => setViewMode('edit')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'edit' ? 'bg-foreground text-background' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                        >
                            <Pencil className="h-3 w-3" />
                            {locale === 'zh' ? '编辑' : 'Edit'}
                        </button>
                    </div>
                    <div className="flex min-w-[64px] items-center gap-1.5 text-xs text-muted-foreground">
                        {saveStatus === 'saving' && (
                            <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                {locale === 'zh' ? '保存中' : 'Saving'}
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

            {/* Title */}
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

            {/* Meta */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{locale === 'zh' ? '更新于 ' : 'Updated '}{formatDate(doc.updated_at, locale)}</span>
                <span>·</span>
                <span>{doc.word_count} {locale === 'zh' ? '字' : 'words'}</span>
            </div>

            <div className="flex items-start gap-2">
                <div className="flex-1">
                    <TagInput
                        value={doc.tags || []}
                        onChange={(tags) => {
                            setSaveStatus('saving')
                            saveMutation.mutate({ tags })
                        }}
                        placeholder={locale === 'zh' ? '新增标签，回车确认' : 'Add tag, press Enter'}
                    />
                </div>
                {/* PR2c: ✨ AI 建议按钮，调 RunAutoTag */}
                <button
                    type="button"
                    onClick={() => autoTagMutation.mutate()}
                    disabled={autoTagMutation.isPending || !doc.markdown?.trim()}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                    title={
                        !doc.markdown?.trim()
                            ? locale === 'zh' ? '请先写入正文' : 'Write some content first'
                            : locale === 'zh' ? 'AI 抽取 3-5 个核心标签' : 'AI suggests 3-5 tags'
                    }
                >
                    {autoTagMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    {locale === 'zh' ? 'AI 建议' : 'AI suggest'}
                </button>
            </div>

            {/* Two-column body */}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                {/* Left: document body */}
                <div className="min-w-0">
                    {viewMode === 'read' ? (
                        <div>
                            {readMarkdown ? (
                                <MarkdownView
                                    markdown={readMarkdown}
                                    theme="things"
                                    className="rounded-xl border border-border bg-background px-8 py-8 shadow-sm"
                                />
                            ) : (
                                <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-background py-16 text-center">
                                    <p className="text-sm text-muted-foreground/60">
                                        {locale === 'zh' ? '文档暂无内容' : 'This document is empty'}
                                    </p>
                                    <button
                                        onClick={() => setViewMode('edit')}
                                        className="rounded-md border border-border px-3 py-1 text-xs text-foreground hover:bg-muted"
                                    >
                                        {locale === 'zh' ? '开始撰写' : 'Start writing'}
                                    </button>
                                </div>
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

                {/* Right: functional modules */}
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
    )
}
