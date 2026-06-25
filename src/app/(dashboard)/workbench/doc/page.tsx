'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check, CloudOff, FileText, Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type DocumentPublishState } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { DocWorkbenchShell } from '@/components/doc-workbench/DocWorkbenchShell'
import { DocPublishDialog } from '@/components/doc-workbench/DocPublishDialog'
import { EmptyState } from '@/components/hf/EmptyState'

/**
 * /workbench/doc —— Obsidian × Cursor 文档创作台（S-7 真集成）。
 *
 * 替换旧 3119 行单文件（保留为 page.legacy.tsx 供一个 release 周期回滚）。
 * 本页只负责文档生命周期（列表/新建/选择/加载/防抖保存/发布），其余（编辑器、
 * AI 对话、行内 diff 评审、tool 内联）全在 DocWorkbenchShell 及其子组件。
 */

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

type CurrentDocumentPublishState = {
    visibility: 'private' | 'public'
    publishedRevisionId: string | null
    hasUnpublishedChanges: boolean
    loading: boolean
    busy: boolean
}

function normalizeDocumentPublishState(data: {
    visibility?: 'private' | 'public'
    published_revision_id?: string | null
    has_unpublished_changes?: boolean
}): Pick<CurrentDocumentPublishState, 'visibility' | 'publishedRevisionId' | 'hasUnpublishedChanges'> {
    return {
        visibility: data.visibility === 'public' ? 'public' : 'private',
        publishedRevisionId: data.published_revision_id ?? null,
        hasUnpublishedChanges: Boolean(data.has_unpublished_changes),
    }
}

export default function WorkbenchDocPage() {
    const { t } = useI18n()
    const searchParams = useSearchParams()
    const requestedDocId = searchParams.get('doc')?.trim() || null
    const [documents, setDocuments] = useState<Array<{ id: string; title: string }>>([])
    const [docId, setDocId] = useState<string | null>(null)
    const [value, setValue] = useState('')
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [booting, setBooting] = useState(true)
    const [err, setErr] = useState<string | null>(null)
    const [publicPublishState, setPublicPublishState] = useState<CurrentDocumentPublishState>({
        visibility: 'private',
        publishedRevisionId: null,
        hasUnpublishedChanges: false,
        loading: false,
        busy: false,
    })

    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const mounted = useRef(true)
    const publishStateSeq = useRef(0)
    // 最新正文走 ref：供发送前 flush 取当前内容（避免闭包拿到旧值）
    const valueRef = useRef(value)
    useEffect(() => {
        valueRef.current = value
    }, [value])
    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
            if (saveTimer.current) clearTimeout(saveTimer.current)
        }
    }, [])

    const refreshList = useCallback(async () => {
        const res = await api.docCreation.listDrafts()
        const docs = (res.drafts ?? res.documents ?? []).map((d) => ({ id: d.id, title: d.title }))
        if (mounted.current) setDocuments(docs)
        return docs
    }, [])

    const applyDocumentPublishState = useCallback((data: DocumentPublishState) => {
        const normalized = normalizeDocumentPublishState(data)
        setPublicPublishState({
            ...normalized,
            loading: false,
            busy: false,
        })
    }, [])

    const refreshDocumentPublishState = useCallback(
        async (id: string) => {
            const seq = publishStateSeq.current + 1
            publishStateSeq.current = seq
            setPublicPublishState({
                visibility: 'private',
                publishedRevisionId: null,
                hasUnpublishedChanges: false,
                loading: true,
                busy: false,
            })

            try {
                const res = await api.documents.get(id)
                if (!mounted.current || publishStateSeq.current !== seq) return
                const normalized = normalizeDocumentPublishState(res)
                setPublicPublishState({
                    ...normalized,
                    loading: false,
                    busy: false,
                })
            } catch (e) {
                if (!mounted.current || publishStateSeq.current !== seq) return
                setPublicPublishState((prev) => ({ ...prev, loading: false }))
                toast.error(t('workbench.publish.loadFailed'))
            }
        },
        [t],
    )

    const loadDoc = useCallback(async (id: string) => {
        const res = await api.docCreation.getDraft(id)
        if (!mounted.current) return
        setDocId(id)
        setValue(res.document.markdown ?? '')
        setSaveStatus('saved')
        void refreshDocumentPublishState(id)
    }, [refreshDocumentPublishState])

    // 启动：query doc 优先；无深链时维持原先选第一篇。
    useEffect(() => {
        let cancelled = false
        ;(async () => {
            try {
                setBooting(true)
                const docs = await refreshList()
                if (cancelled) return
                const targetId = requestedDocId ?? docs[0]?.id
                if (targetId) await loadDoc(targetId)
            } catch (e) {
                if (mounted.current) setErr(e instanceof Error ? e.message : String(e))
            } finally {
                if (mounted.current && !cancelled) setBooting(false)
            }
        })()
        return () => {
            cancelled = true
        }
    }, [refreshList, loadDoc, requestedDocId])

    // 防抖保存（用户编辑）
    const scheduleSave = useCallback(
        (id: string, markdown: string) => {
            if (saveTimer.current) clearTimeout(saveTimer.current)
            setSaveStatus('saving')
            saveTimer.current = setTimeout(async () => {
                try {
                    await api.docCreation.updateDraft(id, { markdown })
                    if (mounted.current) setSaveStatus('saved')
                } catch {
                    if (mounted.current) setSaveStatus('error')
                }
            }, 1200)
        },
        [],
    )

    const onChange = useCallback(
        (next: string) => {
            setValue(next)
            if (docId) scheduleSave(docId, next)
        },
        [docId, scheduleSave],
    )

    // 发送 AI 指令前 flush 待保存：否则 agent 会基于服务端旧文档生成（防抖窗口内的编辑丢失）
    const flushPendingSave = useCallback(async () => {
        if (!docId || !saveTimer.current) return
        clearTimeout(saveTimer.current)
        saveTimer.current = null
        setSaveStatus('saving')
        try {
            await api.docCreation.updateDraft(docId, { markdown: valueRef.current })
            if (mounted.current) setSaveStatus('saved')
        } catch {
            if (mounted.current) setSaveStatus('error')
        }
    }, [docId])

    // AI proposal 采纳后：服务端已落 revision，仅反映、取消待保存
    const onDocumentUpdated = useCallback((markdown: string) => {
        if (saveTimer.current) clearTimeout(saveTimer.current)
        setValue(markdown)
        setSaveStatus('saved')
    }, [])

    const onNewDocument = useCallback(async () => {
        try {
            const untitled = t('workbench.doc.save.untitled')
            const res = await api.docCreation.createDraft({ title: untitled, markdown: `# ${untitled}\n\n` })
            await refreshList()
            await loadDoc(res.document.id)
        } catch (e) {
            setErr(e instanceof Error ? e.message : String(e))
        }
    }, [refreshList, loadDoc, t])

    const [publishOpen, setPublishOpen] = useState(false)

    const handlePublicPublish = useCallback(async () => {
        if (!docId) return
        setPublicPublishState((prev) => ({ ...prev, busy: true }))
        try {
            await flushPendingSave()
            const res = await api.documents.publish(docId)
            if (!mounted.current) return
            applyDocumentPublishState(res)
            toast.success(t('workbench.publish.publishSuccess'))
        } catch (e) {
            if (mounted.current) {
                setPublicPublishState((prev) => ({ ...prev, busy: false }))
                toast.error(
                    e instanceof ApiError && e.status === 409
                        ? t('workbench.publish.conflict')
                        : t('workbench.publish.publishFailed'),
                )
            }
        }
    }, [applyDocumentPublishState, docId, flushPendingSave, t])

    const handlePublicUnpublish = useCallback(async () => {
        if (!docId) return
        setPublicPublishState((prev) => ({ ...prev, busy: true }))
        try {
            const res = await api.documents.unpublish(docId)
            if (!mounted.current) return
            applyDocumentPublishState(res)
            toast.success(t('workbench.publish.unpublishSuccess'))
        } catch (e) {
            if (mounted.current) {
                setPublicPublishState((prev) => ({ ...prev, busy: false }))
                toast.error(
                    e instanceof ApiError && e.status === 409
                        ? t('workbench.publish.conflict')
                        : t('workbench.publish.unpublishFailed'),
                )
            }
        }
    }, [applyDocumentPublishState, docId, t])

    const currentTitle = documents.find((d) => d.id === docId)?.title ?? t('workbench.doc.save.untitled')

    if (booting) {
        return (
            <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-white p-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-neutral-50 px-4 py-2 text-sm text-neutral-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t('workbench.doc.save.loadingDoc')}
                </div>
            </div>
        )
    }
    if (err && !docId) {
        return (
            <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-white p-6">
                <div className="w-full max-w-xl rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                    {t('workbench.doc.save.loadFailed')}{err}
                </div>
            </div>
        )
    }
    if (!docId) {
        return (
            <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-white p-6">
                <EmptyState
                    icon={<FileText className="h-10 w-10" />}
                    title={t('workbench.doc.save.noDocs')}
                    action={
                        <button
                            type="button"
                            onClick={onNewDocument}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:brightness-95"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {t('workbench.doc.save.newDoc')}
                        </button>
                    }
                    className="w-full max-w-xl"
                />
            </div>
        )
    }

    return (
        <>
            <DocWorkbenchShell
                title={currentTitle}
                value={value}
                onChange={onChange}
                documentId={docId}
                onDocumentUpdated={onDocumentUpdated}
                documents={documents}
                onSelectDocument={(id) => void loadDoc(id)}
                onNewDocument={() => void onNewDocument()}
                onExportToSpace={() => setPublishOpen(true)}
                publicPublishState={{
                    isPublished: publicPublishState.visibility === 'public',
                    hasUnpublishedChanges: publicPublishState.hasUnpublishedChanges,
                    loading: publicPublishState.loading,
                    busy: publicPublishState.busy,
                }}
                onPublicPublish={() => void handlePublicPublish()}
                onPublicUnpublish={() => void handlePublicUnpublish()}
                onFlushBeforeSend={flushPendingSave}
                saveBadge={<SaveBadge status={saveStatus} />}
            />
            <DocPublishDialog
                documentId={docId}
                documentTitle={currentTitle}
                open={publishOpen}
                onClose={() => setPublishOpen(false)}
            />
        </>
    )
}

function SaveBadge({ status }: { status: SaveStatus }) {
    const { t } = useI18n()
    if (status === 'saving') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-neutral-50 px-2 py-0.5 text-xs text-neutral-500">
                <Loader2 className="h-3 w-3 animate-spin" /> {t('workbench.doc.save.saving')}
            </span>
        )
    }
    if (status === 'error') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-destructive/20 bg-destructive/5 px-2 py-0.5 text-xs text-destructive">
                <CloudOff className="h-3 w-3" /> {t('workbench.doc.save.saveFailed')}
            </span>
        )
    }
    if (status === 'saved') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                <Check className="h-3 w-3" /> {t('workbench.doc.save.saved')}
            </span>
        )
    }
    return null
}
