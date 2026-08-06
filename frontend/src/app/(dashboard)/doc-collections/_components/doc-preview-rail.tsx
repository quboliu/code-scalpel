'use client'

import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { BookOpen, ChevronLeft, ChevronRight, Image as ImageIcon, Loader2, X } from 'lucide-react'
import { api, type DocumentItem, type DocumentPreviewImage, type DocumentPreviewMetadata } from '@/lib/api'
import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n, type Locale } from '@/lib/i18n'
import { extractFirstParagraph } from '@/lib/tag-color'

type PreviewQuery = UseQueryResult<DocumentPreviewMetadata>

export function DocPreviewRail({
    doc,
    locale,
    open,
    onOpenChange,
    mobileOpen,
    onMobileClose,
}: {
    doc: DocumentItem | null
    locale: Locale
    open: boolean
    onOpenChange: (open: boolean) => void
    /** T8-G：移动端（<xl）无右轨，显式预览意图（?doc= 有效）时以底部抽屉呈现。 */
    mobileOpen: boolean
    /** 关闭移动抽屉：由页面负责清掉 ?doc= 参数。 */
    onMobileClose: () => void
}) {
    const previewQuery = useQuery({
        enabled: (open || mobileOpen) && !!doc?.id,
        queryKey: ['doc-preview', doc?.id],
        queryFn: () => api.documents.preview(doc!.id),
        staleTime: 5 * 60 * 1000,
    })
    const fallbackSummary = useMemo(
        () => extractFirstParagraph(doc?.markdown || '', 420),
        [doc?.markdown],
    )
    const summary = previewQuery.data?.summary || fallbackSummary
    const images = previewQuery.data?.images || []

    const body = (
        <PreviewBody
            doc={doc}
            locale={locale}
            summary={summary}
            images={images}
            previewQuery={previewQuery}
        />
    )

    return (
        <>
            {!open ? (
                <aside className="hidden min-h-0 border-l border-gray-100 bg-white xl:flex xl:flex-col xl:items-center dark:border-gray-800 dark:bg-gray-950">
                    <button
                        type="button"
                        onClick={() => onOpenChange(true)}
                        className="mt-2 inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-900 dark:hover:text-gray-200"
                        aria-label={locale === 'zh' ? '展开预览' : 'Expand preview'}
                        title={locale === 'zh' ? '展开预览' : 'Expand preview'}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div className="mt-3 flex flex-col items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400">
                        <BookOpen className="h-3.5 w-3.5" />
                        <span className="[writing-mode:vertical-rl]">{locale === 'zh' ? '预览' : 'Preview'}</span>
                    </div>
                </aside>
            ) : (
                <aside className="hidden min-h-0 border-l border-gray-100 bg-white xl:flex xl:flex-col dark:border-gray-800 dark:bg-gray-950">
                    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 px-3 dark:border-gray-800">
                        <BookOpen className="h-3.5 w-3.5 text-gray-400" />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                            {locale === 'zh' ? '预览' : 'Preview'}
                        </span>
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-900 dark:hover:text-gray-200"
                            aria-label={locale === 'zh' ? '收起预览' : 'Collapse preview'}
                            title={locale === 'zh' ? '收起预览' : 'Collapse preview'}
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                        {body}
                    </div>
                </aside>
            )}
            <MobilePreviewDrawer locale={locale} open={mobileOpen} onClose={onMobileClose}>
                {body}
            </MobilePreviewDrawer>
        </>
    )
}

// T8-G：移动端无障碍底部抽屉（约 85vh）。ESC / 遮罩 / 关闭按钮退出，
// 打开时焦点进抽屉、关闭后焦点返还触发元素。桌面（xl+）由 CSS 隐藏。
function MobilePreviewDrawer({
    locale,
    open,
    onClose,
    children,
}: {
    locale: Locale
    open: boolean
    onClose: () => void
    children: ReactNode
}) {
    const { t } = useI18n()
    const dialogRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLElement | null>(null)
    const wasOpenRef = useRef(false)
    const onCloseRef = useRef(onClose)
    onCloseRef.current = onClose

    useEffect(() => {
        if (!open) return
        wasOpenRef.current = true
        triggerRef.current = document.activeElement as HTMLElement | null
        dialogRef.current?.focus()
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation()
                onCloseRef.current()
            }
        }
        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [open])

    useEffect(() => {
        if (open) return
        if (!wasOpenRef.current) return
        wasOpenRef.current = false
        triggerRef.current?.focus?.()
        triggerRef.current = null
    }, [open])

    if (!open) return null

    return (
        <div className="fixed inset-0 z-40 xl:hidden">
            <div className="absolute inset-0 bg-black/40" aria-hidden="true" onClick={onClose} />
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={t('docCollections.previewDialogLabel')}
                tabIndex={-1}
                className="absolute inset-x-0 bottom-0 flex h-[85vh] flex-col rounded-t-2xl border-t border-gray-200 bg-white shadow-2xl outline-none dark:border-gray-800 dark:bg-gray-950"
            >
                <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 px-4 dark:border-gray-800">
                    <BookOpen className="h-3.5 w-3.5 text-gray-400" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                        {locale === 'zh' ? '预览' : 'Preview'}
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-900 dark:hover:text-gray-200"
                        aria-label={t('docCollections.closePreview')}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                    {children}
                </div>
            </div>
        </div>
    )
}

function PreviewBody({
    doc,
    locale,
    summary,
    images,
    previewQuery,
}: {
    doc: DocumentItem | null
    locale: Locale
    summary: string
    images: DocumentPreviewImage[]
    previewQuery: PreviewQuery
}) {
    if (!doc) {
        return (
            <div className="flex h-full min-h-[240px] items-center justify-center rounded-lg border border-dashed border-gray-200 px-4 text-center text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400">
                {locale === 'zh' ? '选择一篇文档查看上下文。' : 'Select a document for context.'}
            </div>
        )
    }
    return (
        <div className="space-y-5">
            <div className="border-b border-gray-100 pb-4 dark:border-gray-800">
                <h2 className="text-[16px] font-semibold leading-6 text-gray-950 dark:text-gray-100">
                    {doc.title || (locale === 'zh' ? '无标题' : 'Untitled')}
                </h2>
                <ParadigmSoulStrip assetKind="document" assetId={doc.id} variant="compact" />
                {previewQuery.isLoading ? (
                    <div className="mt-3 space-y-2">
                        <Skeleton className="h-3 w-full rounded" />
                        <Skeleton className="h-3 w-11/12 rounded" />
                        <Skeleton className="h-3 w-2/3 rounded" />
                    </div>
                ) : previewQuery.isError && !summary ? (
                    <p className="mt-3 text-[13px] leading-6 text-gray-500 dark:text-gray-400">
                        {locale === 'zh' ? '摘要暂时不可用。' : 'Summary is unavailable.'}
                    </p>
                ) : (
                    <p className="mt-3 text-[13px] leading-6 text-gray-700 dark:text-gray-300">
                        {summary || (locale === 'zh' ? '暂无摘要。' : 'No summary yet.')}
                    </p>
                )}
            </div>

            <section className="space-y-3">
                <div className="flex items-center gap-2">
                    <ImageIcon className="h-3.5 w-3.5 text-gray-400" />
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                        {locale === 'zh' ? '图片' : 'Images'}
                    </h3>
                    {previewQuery.isLoading ? (
                        <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-gray-400" />
                    ) : (
                        <span className="ml-auto text-[11px] tabular-nums text-gray-400">{images.length}</span>
                    )}
                </div>
                {previewQuery.isLoading ? (
                    <div className="space-y-3">
                        <Skeleton className="h-40 w-full rounded-lg" />
                        <Skeleton className="h-3 w-4/5 rounded" />
                    </div>
                ) : images.length > 0 ? (
                    <div className="space-y-3">
                        {images.map((image) => (
                            <PreviewImageFigure key={`${image.index}:${image.url}`} image={image} locale={locale} />
                        ))}
                    </div>
                ) : (
                    <div className="rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-[13px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        {locale === 'zh' ? '这篇文章未检测到图片。' : 'No images detected in this article.'}
                    </div>
                )}
            </section>
        </div>
    )
}

function PreviewImageFigure({ image, locale }: { image: DocumentPreviewImage; locale: Locale }) {
    const caption = image.caption || image.alt || image.title || `${locale === 'zh' ? '图片' : 'Image'} ${image.index}`
    const description = image.description && image.description !== caption ? image.description : ''

    return (
        <figure className="overflow-hidden rounded-lg border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950">
            <div className="flex min-h-[160px] items-center justify-center bg-gray-50 dark:bg-gray-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={image.url}
                    alt={image.alt || caption}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[280px] w-full object-contain"
                />
            </div>
            <figcaption className="space-y-1 px-3 py-2.5">
                <div className="flex items-start gap-2">
                    <span className="mt-0.5 text-[11px] tabular-nums text-gray-400">{image.index}</span>
                    <p className="min-w-0 flex-1 text-[12px] font-medium leading-5 text-gray-800 dark:text-gray-200">
                        {caption}
                    </p>
                </div>
                {description ? (
                    <p className="pl-5 text-[12px] leading-5 text-gray-500 dark:text-gray-400">{description}</p>
                ) : null}
            </figcaption>
        </figure>
    )
}
