'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ExternalLink, Globe, Loader2, Lock, Maximize2, RefreshCcw, Trash2, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

const RENDERABLE_ENGINES: ReadonlySet<string> = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])
import {
    deleteDiagramSet,
    reindexDiagramSet,
    updateDiagramSet,
    type DiagramSetRow,
    type UpdateDiagramPayload,
} from '@/components/draw/hooks/useDiagramSets'
import { TagEditor } from './TagEditor'
import { useAuthStore } from '@/stores/useAuthStore'

type Props = {
    diagram: DiagramSetRow | null
    open: boolean
    onClose: () => void
    onChanged: () => void
    onDeleted: () => void
    // 公共图库（/diagram-sets）为纯只读浏览：隐藏改名/描述/标签编辑与重索引/删除，
    // 管理动作统一回 Studio + 编辑器。默认 false（保留旧管理语义给其它调用方）。
    readOnly?: boolean
}

/**
 * DiagramDetailDrawer is a modal-style detail / edit pane shown from the
 * /diagram-sets management page when a card is clicked.
 *
 * Sections:
 *   - 名称 / 描述 输入（saved on blur via patch）
 *   - 源码预览（pre 块；只读 —— 修改源码请在 /draw 编辑器内做）
 *   - 标签编辑（TagEditor）
 *   - 操作：重新索引 / 删除 / 在 /draw 中打开
 */
export function DiagramDetailDrawer({ diagram, open, onClose, onChanged, onDeleted, readOnly = false }: Props) {
    const { t } = useI18n()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (diagram) {
            setName(diagram.name)
            setDescription(diagram.description ?? '')
            setError(null)
        }
    }, [diagram?.id])

    if (!diagram) return null

    const patch = async (payload: UpdateDiagramPayload) => {
        setBusy(true)
        setError(null)
        try {
            await updateDiagramSet(diagram.id, payload)
            onChanged()
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setBusy(false)
        }
    }

    const doReindex = async () => {
        setBusy(true)
        setError(null)
        try {
            await reindexDiagramSet(diagram.id)
            onChanged()
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setBusy(false)
        }
    }

    const doDelete = async () => {
        if (!confirm(`确认删除「${diagram.name}」？此操作不可撤销。`)) return
        setBusy(true)
        setError(null)
        try {
            await deleteDiagramSet(diagram.id)
            onDeleted()
            onClose()
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
            setBusy(false)
        }
    }

    const canEdit = !readOnly && Boolean(currentUserId && diagram.owner_id === currentUserId && diagram.can_edit !== false)
    const isPublished = diagram.visibility === 'public' && Boolean(diagram.published_version_id)
    const doPublish = async () => {
        setBusy(true)
        setError(null)
        try {
            await api.diagramSets.publish(diagram.id, { expected_version_no: diagram.latest_version_no ?? 0 })
            onChanged()
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setBusy(false)
        }
    }
    const doUnpublish = async () => {
        setBusy(true)
        setError(null)
        try {
            await api.diagramSets.unpublish(diagram.id)
            onChanged()
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setBusy(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        <span className="mr-2">{diagram.name}</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                            {diagram.engine}
                        </span>
                        {diagram.source_kind === 'builtin' ? (
                            <span className="ml-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-amber-600 dark:text-amber-300">
                                builtin
                            </span>
                        ) : (
                            <span
                                className={`ml-1 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    isPublished
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                        : 'bg-muted text-muted-foreground'
                                }`}
                            >
                                {isPublished ? <Globe size={10} /> : <Lock size={10} />}
                                {isPublished ? (t('common.public') || 'Public') : (t('common.private') || 'Private')}
                            </span>
                        )}
                    </DialogTitle>
                </DialogHeader>

                <ParadigmSoulStrip assetKind="diagram" assetId={diagram.id} variant="compact" />

                <div className="grid max-h-[60vh] grid-cols-2 gap-4 overflow-y-auto">
                    <div className="space-y-3">
                        <div>
                            <label className="mb-1 block text-xs font-medium">名称</label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                onBlur={() => {
                                    if (!readOnly && name.trim() && name !== diagram.name) patch({ name: name.trim() })
                                }}
                                disabled={!canEdit || busy}
                                className="w-full rounded-md border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none disabled:opacity-50"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium">描述</label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                onBlur={() => {
                                    if (!readOnly && description !== (diagram.description ?? ''))
                                        patch({ description })
                                }}
                                disabled={!canEdit || busy}
                                rows={3}
                                className="w-full resize-none rounded-md border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none disabled:opacity-50"
                            />
                        </div>
                        <TagEditor
                            tags={diagram.tags}
                            onChange={(tags) => patch({ tags })}
                            busy={!canEdit || busy}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        {/* C: 内嵌实时预览（task 202605190252）。引擎可渲染时显示真图，
                            否则 fallback 提示「该引擎不支持内嵌预览」。 */}
                        {RENDERABLE_ENGINES.has(diagram.engine) && diagram.source.length > 0 ? (
                            <div className="aspect-video w-full overflow-hidden rounded-md border border-border bg-white">
                                <GraphRenderer
                                    engine={diagram.engine as GraphEngine}
                                    source={diagram.source}
                                    interactionMode="static"
                                    fit
                                    className="h-full w-full border-0 rounded-none"
                                />
                            </div>
                        ) : (
                            <div className="flex aspect-video items-center justify-center rounded-md border border-dashed border-border bg-muted/20 text-[11px] text-muted-foreground">
                                {t('diagramSets.noInlinePreview', { engine: diagram.engine })}
                            </div>
                        )}
                        <div className="mb-1 flex items-center gap-2 text-xs font-medium">
                            源码（只读）
                            <a
                                href="/studio"
                                target="_blank"
                                rel="noreferrer"
                                className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
                            >
                                在 Studio 中打开 <ExternalLink size={11} />
                            </a>
                        </div>
                        <pre className="max-h-48 overflow-auto rounded-md border border-border bg-muted/30 p-2 text-[11px] leading-relaxed">
                            {diagram.source}
                        </pre>
                        <div className="text-[10px] text-muted-foreground">
                            {diagram.source.length} 字符 · {diagram.source.split('\n').length} 行
                        </div>
                    </div>
                </div>

                {error ? (
                    <div className="mt-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-600 dark:text-red-300">
                        {error}
                    </div>
                ) : null}

                <DialogFooter className="flex items-center gap-2">
                    {busy ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Loader2 size={12} className="animate-spin" /> 处理中…
                        </span>
                    ) : null}
                    <div className="ml-auto flex items-center gap-1">
                        {/* templates → diagram-sets 融合 M4：跳全屏详情页（参数化预览 + 版本时间线 + 绑定 codeset） */}
                        <Link
                            href={`/diagram-sets/${diagram.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-2 py-1 text-xs text-primary hover:bg-primary/10"
                        >
                            <Maximize2 size={12} /> {readOnly ? '查看详情' : '打开完整编辑器'}
                        </Link>
                        {/* Phase B：发布到 Market(public) / 撤回(private) —— 仅本人非 builtin 图。 */}
                        {canEdit ? (
                            isPublished ? (
                                <button
                                    type="button"
                                    onClick={doUnpublish}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                                >
                                    <Lock size={12} /> 撤回（私有）
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={doPublish}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/5 px-2 py-1 text-xs text-emerald-600 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-300"
                                >
                                    <UploadCloud size={12} /> 发布到 Market
                                </button>
                            )
                        ) : null}
                        {/* 公共图库只读：重索引/删除等管理动作回 Studio，这里隐藏。 */}
                        {canEdit && (
                            <button
                                type="button"
                                onClick={doReindex}
                                disabled={busy}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                            >
                                <RefreshCcw size={12} /> 重新索引
                            </button>
                        )}
                        {canEdit ? (
                            <button
                                type="button"
                                onClick={doDelete}
                                disabled={busy}
                                className="inline-flex items-center gap-1 rounded-md border border-red-500/40 px-2 py-1 text-xs text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-300"
                            >
                                <Trash2 size={12} /> 删除
                            </button>
                        ) : null}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
