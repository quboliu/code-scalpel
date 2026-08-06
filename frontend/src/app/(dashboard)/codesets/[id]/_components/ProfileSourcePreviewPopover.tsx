'use client'

import { useEffect, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Code2, Loader2, X } from 'lucide-react'

import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import { CodeMirrorViewer, FileIcon } from '@/components/file-browser'

import { fileLeaf, PROFILE_SOURCE_PREVIEW_THEME, type SourcePreviewTarget } from './profile-source-utils'

export function ProfileSourcePreviewPopover({
    projectId,
    target,
    onClose,
    onOpenFile,
}: {
    projectId: string
    target: SourcePreviewTarget | null
    onClose: () => void
    onOpenFile: (target: SourcePreviewTarget) => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const filePath = target?.path || ''
    const { data: contentData, isLoading, error, refetch } = useQuery({
        queryKey: ['profile-source-preview', projectId, filePath],
        queryFn: () => api.files.content(projectId, filePath),
        enabled: !!filePath,
        staleTime: 5 * 60 * 1000,
    })
    const { data: declarationsData } = useQuery({
        queryKey: ['profile-source-preview-declarations', projectId, filePath],
        queryFn: () => api.graph.analysis.fileDeclarations(projectId, filePath),
        enabled: !!filePath && !!contentData && !contentData.is_binary,
        staleTime: 5 * 60 * 1000,
    })
    useEffect(() => {
        if (!target) return
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [onClose, target])

    if (!target) return null

    const fileName = contentData?.name || fileLeaf(filePath)
    const languageLabel = (contentData?.extension || fileName.split('.').pop() || 'text').replace(/^\./, '') || 'text'
    const popoverStyle = target.placement
        ? ({
            ...PROFILE_SOURCE_PREVIEW_THEME,
            left: target.placement.left,
            top: target.placement.top,
            width: target.placement.width,
            height: target.placement.height,
        } as CSSProperties)
        : ({
            ...PROFILE_SOURCE_PREVIEW_THEME,
            left: '50%',
            top: 104,
            width: 'min(720px, calc(100vw - 36px))',
            height: 'min(540px, calc(100vh - 122px))',
            transform: 'translateX(-50%)',
        } as CSSProperties)

    return (
        <div className="pointer-events-none fixed inset-0 z-50">
            <section
                role="dialog"
                aria-modal="false"
                aria-labelledby="profile-source-preview-title"
                className="profile-source-preview dark pointer-events-auto fixed flex flex-col overflow-hidden rounded-lg border border-white/10 bg-[#252a33] text-slate-100 shadow-[0_24px_80px_rgba(15,23,42,0.42)]"
                style={popoverStyle}
            >
                <header className="flex h-10 shrink-0 items-center gap-3 border-b border-white/10 bg-[#222731] px-3">
                    <FileIcon name={fileName} className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                        <h2 id="profile-source-preview-title" className="truncate font-mono text-[12px] font-medium text-slate-300" title={filePath}>
                            {filePath}
                            {target.line ? `#L${target.line}` : ''}
                        </h2>
                        {target.requestedPath && target.requestedPath !== filePath ? (
                            <div className="truncate font-mono text-[10px] text-slate-500" title={target.requestedPath}>
                                {zh ? '由引用解析：' : 'Resolved from: '}{target.requestedPath}
                            </div>
                        ) : null}
                    </div>
                    <span className="rounded bg-white/8 px-2 py-0.5 font-mono text-[11px] text-slate-300">{languageLabel}</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                        aria-label={zh ? '关闭源码预览' : 'Close source preview'}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div className="min-h-0 flex-1 bg-[#252a33]">
                    {isLoading ? (
                        <div className="flex h-full items-center justify-center gap-2 text-[13px] text-slate-400">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {zh ? '正在加载源码...' : 'Loading source...'}
                        </div>
                    ) : error ? (
                        <div className="flex h-full items-center justify-center px-6">
                            <div className="max-w-md rounded-md border border-red-400/25 bg-red-950/20 p-4 text-sm text-red-100">
                                <div className="font-semibold">{zh ? '源码加载失败' : 'Failed to load source'}</div>
                                <div className="mt-1 break-words font-mono text-xs text-red-200/80">{error instanceof Error ? error.message : String(error)}</div>
                                <Button type="button" variant="outline" size="sm" className="mt-3 h-8 rounded-md border-white/10 bg-white/10 text-slate-100 hover:bg-white/15" onClick={() => refetch()}>
                                    {zh ? '重试' : 'Retry'}
                                </Button>
                            </div>
                        </div>
                    ) : contentData?.is_binary ? (
                        <div className="flex h-full items-center justify-center px-6">
                            <div className="rounded-md border border-white/10 bg-white/5 p-5 text-center">
                                <Code2 className="mx-auto h-8 w-8 text-slate-500" />
                                <p className="mt-3 text-sm font-medium text-slate-200">{zh ? '二进制文件无法预览' : 'Binary file cannot be previewed'}</p>
                            </div>
                        </div>
                    ) : contentData ? (
                        <CodeMirrorViewer
                            content={contentData.content}
                            fileName={fileName}
                            extension={contentData.extension || ''}
                            targetLine={target?.line ?? null}
                            targetColumn={target?.column ?? null}
                            truncated={contentData.truncated}
                            locale={locale}
                            projectId={projectId}
                            declarations={declarationsData || undefined}
                            onGoToDefinition={(file, line, column) => onOpenFile({ path: file, line, column })}
                        />
                    ) : (
                        <div className="flex h-full items-center justify-center text-[13px] text-slate-400">
                            {zh ? '暂无源码内容。' : 'No source content.'}
                        </div>
                    )}
                </div>
            </section>
        </div>
    )
}
