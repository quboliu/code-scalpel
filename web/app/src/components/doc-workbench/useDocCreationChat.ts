'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type DocCreationProposal } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

/**
 * doc-creation 创作闭环的对话 hook（S-3）。
 *
 * 闭环（非流式）：send(goal) → createPlan → generatePlan → 得到 proposal →
 * 在对话里以助手卡呈现 preview + Accept/Reject；accept 走 applyProposal 把新
 * markdown 回写文档。
 *
 * 说明：doc-creation 的 generate 是请求/响应（非 SSE），故对话为请求/响应式，
 * 不复用 draw 的流式外壳——见 04-verification S-3 决策记录。
 *
 * 已含 codex 复审硬化：网络级互斥（inflightRef）、卸载/stale 守卫（mountedRef +
 * docIdRef + proposal.document_id 校验）、proposal.status 状态机（非 pending 不可
 * 采纳）、conflicted/409 处理、回写优先用 revision.markdown_snapshot 且缺失不清空。
 * 仍延后到生产：operation_intent 推断、长 generate 取消/进度、多轮 refinement 复用
 * plan、apply 后全量 query invalidation（见 04-verification S-3）。
 */

export type DocChatStatus =
    | 'generating'
    | 'ready'
    | 'applying'
    | 'applied'
    | 'rejected'
    | 'conflicted'
    | 'error'

export interface DocChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    status?: DocChatStatus
    proposal?: DocCreationProposal
    error?: string
}

/** 选区锚点（text-context）：用于 replace_range 精准编辑。 */
export interface SelectionAnchor {
    text: string
    prefix: string
    suffix: string
}

export interface UseDocCreationChatOptions {
    documentId: string | null
    onDocumentUpdated?: (markdown: string) => void
    operationIntent?: 'create' | 'rewrite_document' | 'append_section' | 'replace_section'
    outputLanguage?: string
    /** @项目：作为取证素材的源项目 id（S-4 @ 上下文）。 */
    sourceProjectIds?: string[]
    /** @模板：文档骨架模板版本 id（S-4 @ 上下文）。 */
    templateVersionId?: string
}

function errText(e: unknown): string {
    return e instanceof Error ? e.message : String(e)
}

function isConflict(e: unknown): boolean {
    const m = errText(e).toLowerCase()
    return m.includes('409') || m.includes('conflict')
}

export function useDocCreationChat({
    documentId,
    onDocumentUpdated,
    operationIntent = 'rewrite_document',
    outputLanguage = 'zh',
    sourceProjectIds,
    templateVersionId,
}: UseDocCreationChatOptions) {
    const { t } = useI18n()
    const [messages, setMessages] = useState<DocChatMessage[]>([])
    const [busy, setBusy] = useState(false)

    const seq = useRef(0)
    const nextId = () => `m${++seq.current}`
    const mounted = useRef(true)
    const inflight = useRef(false) // 网络级互斥：send/accept/reject 共用
    const docIdRef = useRef(documentId)
    // @ 上下文走 ref，避免数组身份变化导致 useCallback churn / stale
    const attachRef = useRef<{ sourceProjectIds?: string[]; templateVersionId?: string }>({
        sourceProjectIds,
        templateVersionId,
    })

    useEffect(() => {
        docIdRef.current = documentId
    }, [documentId])
    useEffect(() => {
        attachRef.current = { sourceProjectIds, templateVersionId }
    }, [sourceProjectIds, templateVersionId])

    // 单 active proposal（codex S-5 复审 #1）：有未处理的 ready proposal 时禁发新指令，
    // 避免"主区显示 B 的 diff、用户却采纳 A"的错位
    const hasPendingReview = messages.some((m) => m.status === 'ready')
    const pendingReviewRef = useRef(hasPendingReview)
    useEffect(() => {
        pendingReviewRef.current = hasPendingReview
    }, [hasPendingReview])
    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])

    const patch = (id: string, p: Partial<DocChatMessage>) => {
        if (!mounted.current) return
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...p } : m)))
    }

    const send = useCallback(
        async (goal: string, selection?: SelectionAnchor) => {
            const text = goal.trim()
            const reqDocId = documentId
            if (!text || inflight.current || !reqDocId || pendingReviewRef.current) return
            inflight.current = true
            const userId = nextId()
            const asstId = nextId()
            setMessages((prev) => [
                ...prev,
                { id: userId, role: 'user', content: text },
                { id: asstId, role: 'assistant', content: t('workbench.doc.chat.generating'), status: 'generating' },
            ])
            setBusy(true)
            try {
                const { sourceProjectIds: spIds, templateVersionId: tvId } = attachRef.current
                // 有选区 → replace_range 精准编辑（选区经 plan_json.selection_anchor，后端锚定）
                const rangeEdit = selection && selection.text.trim()
                const plan = await api.docCreation.createPlan({
                    goal: text,
                    target_document_id: reqDocId,
                    operation_intent: rangeEdit ? 'replace_range' : operationIntent,
                    output_language: outputLanguage,
                    apply_mode: 'confirm',
                    ...(spIds && spIds.length ? { source_project_ids: spIds } : {}),
                    ...(tvId ? { document_template_version_id: tvId } : {}),
                    ...(rangeEdit
                        ? {
                              plan_json: {
                                  selection_anchor: {
                                      type: 'text_context_v1',
                                      selected_text: selection!.text,
                                      prefix: selection!.prefix,
                                      suffix: selection!.suffix,
                                  },
                              },
                          }
                        : {}),
                })
                const gen = await api.docCreation.generatePlan(plan.id)
                // stale 守卫：请求途中文档被切换则丢弃（不串到别的文档）
                if (!mounted.current || docIdRef.current !== reqDocId) return
                const p = gen.proposal
                const pending = p.status === 'pending'
                patch(asstId, {
                    status: pending ? 'ready' : 'conflicted',
                    proposal: p,
                    content: pending
                        ? p.summary || t('workbench.doc.chat.generated')
                        : t('workbench.doc.chat.staleAfterGen'),
                })
            } catch (e) {
                patch(asstId, { status: 'error', error: errText(e) })
            } finally {
                inflight.current = false
                if (mounted.current) setBusy(false)
            }
        },
        [documentId, operationIntent, outputLanguage, t],
    )

    const accept = useCallback(
        async (msgId: string, proposal: DocCreationProposal) => {
            // 按 proposal 粒度互斥 + 仅 pending 可采纳 + 文档一致性校验
            if (inflight.current) return
            if (proposal.status !== 'pending') {
                patch(msgId, { status: 'conflicted', content: t('workbench.doc.chat.staleProposal') })
                return
            }
            if (proposal.document_id !== docIdRef.current) {
                patch(msgId, { status: 'error', error: t('workbench.doc.chat.wrongDoc') })
                return
            }
            inflight.current = true
            setBusy(true)
            patch(msgId, { status: 'applying' })
            try {
                const res = await api.docCreation.applyProposal(proposal.id)
                // 权威回写：优先 revision 快照，缺失不清空 canvas
                const md = res.revision?.markdown_snapshot || res.document?.document?.markdown
                if (md) onDocumentUpdated?.(md)
                patch(msgId, { status: 'applied' })
            } catch (e) {
                if (isConflict(e)) {
                    patch(msgId, { status: 'conflicted', content: t('workbench.doc.chat.docChanged') })
                } else {
                    patch(msgId, { status: 'ready', error: errText(e) })
                }
            } finally {
                inflight.current = false
                if (mounted.current) setBusy(false)
            }
        },
        [onDocumentUpdated, t],
    )

    const reject = useCallback(async (msgId: string, proposal: DocCreationProposal) => {
        if (inflight.current) return
        inflight.current = true
        setBusy(true)
        patch(msgId, { status: 'applying' })
        try {
            await api.docCreation.rejectProposal(proposal.id)
            patch(msgId, { status: 'rejected' })
        } catch (e) {
            patch(msgId, { status: 'ready', error: errText(e) })
        } finally {
            inflight.current = false
            if (mounted.current) setBusy(false)
        }
    }, [])

    return { messages, busy, send, accept, reject, hasPendingReview }
}
