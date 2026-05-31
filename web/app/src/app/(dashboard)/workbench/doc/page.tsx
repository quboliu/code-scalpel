'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CloudOff, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { DocWorkbenchShell } from '@/components/doc-workbench/DocWorkbenchShell'
import { DocPublishDialog } from '@/components/doc-workbench/DocPublishDialog'

/**
 * /workbench/doc —— Obsidian × Cursor 文档创作台（S-7 真集成）。
 *
 * 替换旧 3119 行单文件（保留为 page.legacy.tsx 供一个 release 周期回滚）。
 * 本页只负责文档生命周期（列表/新建/选择/加载/防抖保存/发布），其余（编辑器、
 * AI 对话、行内 diff 评审、tool 内联）全在 DocWorkbenchShell 及其子组件。
 */

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export default function WorkbenchDocPage() {
    const { t } = useI18n()
    const [documents, setDocuments] = useState<Array<{ id: string; title: string }>>([])
    const [docId, setDocId] = useState<string | null>(null)
    const [value, setValue] = useState('')
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [booting, setBooting] = useState(true)
    const [err, setErr] = useState<string | null>(null)

    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const mounted = useRef(true)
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

    const loadDoc = useCallback(async (id: string) => {
        const res = await api.docCreation.getDraft(id)
        if (!mounted.current) return
        setDocId(id)
        setValue(res.document.markdown ?? '')
        setSaveStatus('saved')
    }, [])

    // 启动：拉列表，选第一篇（无则空，等用户新建）
    useEffect(() => {
        ;(async () => {
            try {
                const docs = await refreshList()
                if (docs.length > 0) await loadDoc(docs[0].id)
            } catch (e) {
                if (mounted.current) setErr(e instanceof Error ? e.message : String(e))
            } finally {
                if (mounted.current) setBooting(false)
            }
        })()
    }, [refreshList, loadDoc])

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

    const currentTitle = documents.find((d) => d.id === docId)?.title ?? t('workbench.doc.save.untitled')

    if (booting) {
        return (
            <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-sm text-neutral-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('workbench.doc.save.loadingDoc')}
            </div>
        )
    }
    if (err && !docId) {
        return <div className="p-8 text-sm text-rose-600">{t('workbench.doc.save.loadFailed')}{err}</div>
    }
    if (!docId) {
        return (
            <div className="flex h-[calc(100vh-3.5rem)] flex-col items-center justify-center gap-3 text-neutral-400">
                <p className="text-sm">{t('workbench.doc.save.noDocs')}</p>
                <button
                    type="button"
                    onClick={onNewDocument}
                    className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
                >
                    {t('workbench.doc.save.newDoc')}
                </button>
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
                onPublish={() => setPublishOpen(true)}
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
            <span className="inline-flex items-center gap-1 text-xs text-neutral-400">
                <Loader2 className="h-3 w-3 animate-spin" /> {t('workbench.doc.save.saving')}
            </span>
        )
    }
    if (status === 'error') {
        return (
            <span className="inline-flex items-center gap-1 text-xs text-rose-500">
                <CloudOff className="h-3 w-3" /> {t('workbench.doc.save.saveFailed')}
            </span>
        )
    }
    if (status === 'saved') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600">
                <Check className="h-3 w-3" /> {t('workbench.doc.save.saved')}
            </span>
        )
    }
    return null
}
