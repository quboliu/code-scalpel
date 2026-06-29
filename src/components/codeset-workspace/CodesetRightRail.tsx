'use client'

import { useState } from 'react'
import type { ElementType } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Loader2, MessageSquare, StickyNote, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { api, type CodeAnnotation } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { CodesetQaDrawer } from './CodesetQaDrawer'

export type CodesetRightRailTab = 'annotations' | 'qa'

export interface CodeSelectionRange {
    startLine: number
    endLine: number
    selectedText: string
}

interface CodesetRightRailProps {
    projectId: string
    activePath: string
    activeTab: CodesetRightRailTab
    selection: CodeSelectionRange | null
    onTabChange: (tab: CodesetRightRailTab) => void
    onClose: () => void
}

function rangeLabel(annotation: Pick<CodeAnnotation, 'start_line' | 'end_line'>) {
    return annotation.start_line === annotation.end_line
        ? `L${annotation.start_line}`
        : `L${annotation.start_line}-L${annotation.end_line}`
}

function CodeAnnotationsPanel({
    projectId,
    activePath,
    selection,
}: {
    projectId: string
    activePath: string
    selection: CodeSelectionRange | null
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [body, setBody] = useState('')

    const annotationsQuery = useQuery({
        queryKey: ['code-annotations', projectId, activePath],
        queryFn: () => api.codeAnnotations.list(projectId, activePath),
        enabled: !!activePath,
        staleTime: 20_000,
    })

    const annotationKey = ['code-annotations', projectId, activePath]
    const createMutation = useMutation({
        mutationFn: () => {
            if (!activePath || !selection) throw new Error(zh ? '请先选择代码范围' : 'Select a code range first')
            return api.codeAnnotations.create(projectId, {
                file_path: activePath,
                start_line: selection.startLine,
                end_line: selection.endLine,
                body_markdown: body.trim(),
            })
        },
        onSuccess: () => {
            setBody('')
            queryClient.invalidateQueries({ queryKey: annotationKey })
            toast.success(zh ? '批注已保存' : 'Annotation saved')
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : (zh ? '批注保存失败' : 'Failed to save annotation'))
        },
    })

    const updateMutation = useMutation({
        mutationFn: ({ annotation, status }: { annotation: CodeAnnotation; status: 'open' | 'resolved' }) =>
            api.codeAnnotations.update(projectId, annotation.id, { status }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: annotationKey })
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (annotation: CodeAnnotation) => api.codeAnnotations.remove(projectId, annotation.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: annotationKey })
            toast.success(zh ? '批注已删除' : 'Annotation deleted')
        },
    })

    const items = annotationsQuery.data?.items || []
    const openCount = items.filter((item) => item.status !== 'resolved').length
    const canCreate = !!activePath && !!selection && body.trim().length > 0 && !createMutation.isPending

    return (
        <div className="flex h-full min-h-0 flex-col bg-white">
            <div className="shrink-0 border-b border-gray-100 p-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-950">Code Annotation</p>
                        <p className="truncate font-mono text-[11px] text-gray-400">{activePath || (zh ? '未选择文件' : 'No file selected')}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-500">
                        {openCount} open
                    </span>
                </div>

                <div className="mt-3 rounded-lg border border-gray-100 bg-gray-50 p-2">
                    {selection ? (
                        <>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-gray-500">
                                <span>{zh ? '选中范围' : 'Selection'}</span>
                                <span>{selection.startLine === selection.endLine ? `L${selection.startLine}` : `L${selection.startLine}-L${selection.endLine}`}</span>
                            </div>
                            <pre className="mt-1 max-h-20 overflow-hidden whitespace-pre-wrap break-words rounded-md bg-white p-2 font-mono text-[11px] leading-4 text-gray-500">
                                {selection.selectedText.slice(0, 500)}
                            </pre>
                        </>
                    ) : (
                        <p className="text-xs leading-5 text-gray-500">
                            {zh ? '在代码区拖选一段源码后，可在这里创建批注。' : 'Select a source range in the editor to create an annotation here.'}
                        </p>
                    )}
                    <textarea
                        value={body}
                        onChange={(event) => setBody(event.target.value)}
                        disabled={!selection || !activePath}
                        placeholder={zh ? '写下这段代码的设计说明、风险或 TODO...' : 'Write design notes, risk, or TODO for this code range...'}
                        className="mt-2 min-h-[82px] w-full resize-none rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm outline-none placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-gray-100 disabled:bg-gray-50"
                    />
                    <Button
                        type="button"
                        size="sm"
                        disabled={!canCreate}
                        onClick={() => createMutation.mutate()}
                        className="mt-2 h-8 w-full gap-1.5 rounded-lg"
                    >
                        {createMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <StickyNote className="h-3.5 w-3.5" />}
                        {zh ? '保存批注' : 'Save annotation'}
                    </Button>
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {annotationsQuery.isLoading ? (
                    <div className="flex h-full items-center justify-center text-xs text-gray-400">
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        {zh ? '加载批注' : 'Loading annotations'}
                    </div>
                ) : items.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-6 text-center text-xs leading-5 text-gray-400">
                        <StickyNote className="mb-3 h-8 w-8 text-gray-300" />
                        {zh ? '当前文件还没有代码批注。' : 'No annotations for this file yet.'}
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {items.map((annotation) => {
                            const resolved = annotation.status === 'resolved'
                            const statusPending = updateMutation.isPending && updateMutation.variables?.annotation.id === annotation.id
                            const deletePending = deleteMutation.isPending && deleteMutation.variables?.id === annotation.id
                            return (
                                <article
                                    key={annotation.id}
                                    className={cn(
                                        'rounded-lg border bg-white p-3 shadow-sm',
                                        resolved ? 'border-gray-100 opacity-70' : 'border-gray-200',
                                    )}
                                >
                                    <div className="mb-2 flex items-center gap-2">
                                        <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-gray-600">
                                            {rangeLabel(annotation)}
                                        </span>
                                        <span className={cn(
                                            'rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                            resolved ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700',
                                        )}>
                                            {resolved ? 'resolved' : 'open'}
                                        </span>
                                        <span className="ml-auto text-[10px] text-gray-400">{formatDate(annotation.updated_at, locale)}</span>
                                    </div>
                                    <MarkdownView
                                        markdown={annotation.body_markdown}
                                        compact
                                        preview
                                        fileLinkBase={`/codesets/${projectId}/files`}
                                        className="codeset-qa-markdown"
                                    />
                                    <div className="mt-3 flex items-center gap-1.5">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={statusPending}
                                            onClick={() => updateMutation.mutate({ annotation, status: resolved ? 'open' : 'resolved' })}
                                            className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                                        >
                                            {statusPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                                            {resolved ? (zh ? '重开' : 'Reopen') : (zh ? '解决' : 'Resolve')}
                                        </Button>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            disabled={deletePending}
                                            onClick={() => deleteMutation.mutate(annotation)}
                                            className="ml-auto h-7 w-7 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                            title={zh ? '删除批注' : 'Delete annotation'}
                                        >
                                            {deletePending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}

export function CodesetRightRail({
    projectId,
    activePath,
    activeTab,
    selection,
    onTabChange,
    onClose,
}: CodesetRightRailProps) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const tabs: Array<{ key: CodesetRightRailTab; label: string; icon: ElementType }> = [
        { key: 'annotations', label: zh ? '批注' : 'Annotations', icon: StickyNote },
        { key: 'qa', label: 'Cody', icon: MessageSquare },
    ]

    return (
        <aside className="flex h-full w-[min(28rem,92vw)] shrink-0 flex-col border-l border-gray-100 bg-white">
            <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 px-3">
                <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg bg-gray-100 p-0.5">
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const active = activeTab === tab.key
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => onTabChange(tab.key)}
                                className={cn(
                                    'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors',
                                    active ? 'bg-white text-gray-950 shadow-sm' : 'text-gray-500 hover:text-gray-900',
                                )}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {tab.label}
                            </button>
                        )
                    })}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                    aria-label={zh ? '关闭右栏' : 'Close rail'}
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="min-h-0 flex-1">
                {activeTab === 'annotations' ? (
                    <CodeAnnotationsPanel projectId={projectId} activePath={activePath} selection={selection} />
                ) : (
                    <CodesetQaDrawer projectId={projectId} activePath={activePath} onClose={onClose} embedded />
                )}
            </div>
        </aside>
    )
}
