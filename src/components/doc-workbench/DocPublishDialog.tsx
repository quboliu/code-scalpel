'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, UploadCloud, X } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

/**
 * Export to Space 对话框（把文档导出到某个 Codeset 的 Space 文件树）。
 * 注意：这是 Export to Space，**不是**「发布到公共库」(Publish)——后者见
 * DocWorkbenchShell 的公共 Publish 按钮 / api.documents.publish。两者语义不同，
 * 详见 CONTEXT.md。历史代码标识符（publishDraft / PublishDraftToSpace）保留。
 * publishDraft(documentId, { project_id(必填), path, visibility, overwrite }) → space_item。
 * 用项目下拉替代旧版手敲 Project ID。
 */

export interface DocPublishDialogProps {
    documentId: string
    documentTitle: string
    open: boolean
    onClose: () => void
    onPublished?: (spacePath: string) => void
}

function defaultPath(title: string): string {
    const t = title.trim() || 'untitled'
    return `${t.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80)}.md`
}

export function DocPublishDialog({ documentId, documentTitle, open, onClose, onPublished }: DocPublishDialogProps) {
    const { t } = useI18n()
    const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([])
    const [projectId, setProjectId] = useState('')
    const [path, setPath] = useState('')
    const [visibility, setVisibility] = useState<'project' | 'private'>('project')
    const [overwrite, setOverwrite] = useState(false)
    const [loading, setLoading] = useState(false)
    const [publishing, setPublishing] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [doneePath, setDonePath] = useState<string | null>(null)
    const mounted = useRef(true)

    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])

    // 打开时拉项目 + 重置
    useEffect(() => {
        if (!open) return
        setError(null)
        setDonePath(null)
        setPath(defaultPath(documentTitle))
        setLoading(true)
        ;(async () => {
            try {
                const res = await api.projects.list({ page_size: 100, include_public: true })
                if (!mounted.current) return
                const list = res.projects.map((p) => ({ id: p.id, name: p.name }))
                setProjects(list)
                setProjectId((cur) => cur || list[0]?.id || '')
            } catch (e) {
                if (mounted.current) setError(e instanceof Error ? e.message : String(e))
            } finally {
                if (mounted.current) setLoading(false)
            }
        })()
    }, [open, documentTitle])

    if (!open) return null

    const publish = async () => {
        if (!projectId || publishing) return
        setPublishing(true)
        setError(null)
        try {
            const res = await api.docCreation.publishDraft(documentId, {
                project_id: projectId,
                path: path.trim() || defaultPath(documentTitle),
                visibility,
                overwrite,
            })
            const sp = res.space_item?.path ?? path
            setDonePath(sp)
            onPublished?.(sp)
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e))
        } finally {
            if (mounted.current) setPublishing(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onMouseDown={onClose}>
            <div
                className="w-full max-w-md rounded-2xl border border-black/10 bg-white shadow-xl"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                        <UploadCloud className="h-4 w-4 text-blue-600" />
                        {t('workbench.doc.publish.title')}
                    </div>
                    <button type="button" onClick={onClose} className="text-neutral-400 hover:text-neutral-600">
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {doneePath ? (
                    <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
                        <Check className="h-8 w-8 text-emerald-500" />
                        <p className="text-sm text-neutral-700">{t('workbench.doc.publish.done')}</p>
                        <code className="rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-600">{doneePath}</code>
                        <button
                            type="button"
                            onClick={onClose}
                            className="mt-2 rounded-lg bg-neutral-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-neutral-800"
                        >
                            {t('workbench.doc.publish.close')}
                        </button>
                    </div>
                ) : (
                    <div className="space-y-3 px-5 py-4">
                        <label className="block">
                            <span className="mb-1 block text-xs font-medium text-neutral-500">{t('workbench.doc.publish.project')}</span>
                            {loading ? (
                                <div className="flex items-center gap-2 py-2 text-xs text-neutral-400">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('workbench.doc.publish.loadingProjects')}
                                </div>
                            ) : (
                                <select
                                    value={projectId}
                                    onChange={(e) => setProjectId(e.target.value)}
                                    className="w-full rounded-lg border border-black/10 px-2.5 py-1.5 text-sm focus:border-blue-300 focus:outline-none"
                                >
                                    {projects.length === 0 && <option value="">{t('workbench.doc.publish.noProjects')}</option>}
                                    {projects.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </label>

                        <label className="block">
                            <span className="mb-1 block text-xs font-medium text-neutral-500">{t('workbench.doc.publish.path')}</span>
                            <input
                                value={path}
                                onChange={(e) => setPath(e.target.value)}
                                placeholder={defaultPath(documentTitle)}
                                className="w-full rounded-lg border border-black/10 px-2.5 py-1.5 text-sm focus:border-blue-300 focus:outline-none"
                            />
                        </label>

                        <div className="grid grid-cols-2 gap-2">
                            <label className="block">
                                <span className="mb-1 block text-xs font-medium text-neutral-500">{t('workbench.doc.publish.visibility')}</span>
                                <select
                                    value={visibility}
                                    onChange={(e) => setVisibility(e.target.value === 'private' ? 'private' : 'project')}
                                    className="w-full rounded-lg border border-black/10 px-2.5 py-1.5 text-sm focus:border-blue-300 focus:outline-none"
                                >
                                    <option value="project">{t('workbench.doc.publish.visProject')}</option>
                                    <option value="private">{t('workbench.doc.publish.visPrivate')}</option>
                                </select>
                            </label>
                            <label className="flex items-end gap-2 pb-1.5 text-xs text-neutral-600">
                                <input
                                    type="checkbox"
                                    checked={overwrite}
                                    onChange={(e) => setOverwrite(e.target.checked)}
                                    className="h-3.5 w-3.5"
                                />
                                {t('workbench.doc.publish.overwrite')}
                            </label>
                        </div>

                        {error && <p className="text-xs text-rose-600">{error}</p>}

                        <button
                            type="button"
                            onClick={publish}
                            disabled={!projectId || publishing}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400"
                        >
                            {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                            {t('workbench.doc.publish.submit')}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}

export default DocPublishDialog
