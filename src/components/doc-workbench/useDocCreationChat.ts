'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type DocCreationProposal, type ResolvedParadigmReference } from '@/lib/api'
import {
    serializeParadigmReferences,
    type ComposerReference,
} from '@/components/composer'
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
 * 多轮细修只复用上一版整文 proposal.preview_markdown，并按 doc-creation 引擎事实约束
 * 拼入 goal；replace_range 仍保持一次性选区编辑。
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

/**
 * 本轮 / 命令调用（arm-the-turn，ADR 0015 §八）。skill_slug 非空时后端把该 skill
 * 的 prompt 拌进本轮 goal（doc 是 freeform 引擎，命令配方经 goal 注入）。
 */
export interface DocChatCommand {
    skillSlug?: string
    builtin?: string
}

type DocCreationOperationIntent =
    | 'create'
    | 'rewrite_document'
    | 'append_section'
    | 'replace_section'
    | 'replace_range'

export interface UseDocCreationChatOptions {
    documentId: string | null
    onDocumentUpdated?: (markdown: string) => void
    operationIntent?: 'create' | 'rewrite_document' | 'append_section' | 'replace_section'
    outputLanguage?: string
    /** @项目：作为取证素材的源项目 id（S-4 @ 上下文）。 */
    sourceProjectIds?: string[]
    /** @模板：文档骨架模板版本 id（S-4 @ 上下文）。 */
    templateVersionId?: string
    /** @图集：图表集合 id，经 plan_json.diagram_set_ids 透传给 doc-creation。 */
    diagramSetIds?: string[]
    /** S4b：独立于既有 Composer references 的范式双链参照。 */
    paradigmReferences?: ComposerReference[]
}

function errText(e: unknown): string {
    return e instanceof Error ? e.message : String(e)
}

function isConflict(e: unknown): boolean {
    const m = errText(e).toLowerCase()
    return m.includes('409') || m.includes('conflict')
}

const REFINEMENT_PREVIEW_LIMIT = 6000

function isRangeProposal(proposal: DocCreationProposal): boolean {
    return proposal.operation_type === 'replace_range'
}

function trimPreviousPreview(markdown: string): string {
    const text = markdown.trim()
    if (text.length <= REFINEMENT_PREVIEW_LIMIT) return text
    return `${text.slice(0, REFINEMENT_PREVIEW_LIMIT)}\n\n[上一版内容过长，已截断到前 ${REFINEMENT_PREVIEW_LIMIT} 字]`
}

function buildRefinementGoal(previousMarkdown: string, instruction: string): string {
    return `这是上一版生成的完整文档：\n${trimPreviousPreview(previousMarkdown)}\n\n请在此基础上按以下要求调整，并仍输出完整文档：${instruction}`
}

export function useDocCreationChat({
    documentId,
    onDocumentUpdated,
    operationIntent = 'rewrite_document',
    outputLanguage = 'zh',
    sourceProjectIds,
    templateVersionId,
    diagramSetIds,
    paradigmReferences,
}: UseDocCreationChatOptions) {
    const { t } = useI18n()
    const [messages, setMessages] = useState<DocChatMessage[]>([])
    const [busy, setBusy] = useState(false)
    const [resolvedReferences, setResolvedReferences] = useState<ResolvedParadigmReference[]>([])
    const [activeParadigmReferences, setActiveParadigmReferences] = useState<ComposerReference[]>([])

    const seq = useRef(0)
    const nextId = () => `m${++seq.current}`
    const mounted = useRef(true)
    const inflight = useRef(false) // 网络级互斥：send/accept/reject 共用
    const docIdRef = useRef(documentId)
    const messagesRef = useRef<DocChatMessage[]>([])
    // @ 上下文走 ref，避免数组身份变化导致 useCallback churn / stale
    const attachRef = useRef<{ sourceProjectIds?: string[]; templateVersionId?: string; diagramSetIds?: string[]; paradigmReferences?: ComposerReference[] }>({
        sourceProjectIds,
        templateVersionId,
        diagramSetIds,
        paradigmReferences,
    })

    useEffect(() => {
        docIdRef.current = documentId
    }, [documentId])
    useEffect(() => {
        attachRef.current = { sourceProjectIds, templateVersionId, diagramSetIds, paradigmReferences }
    }, [sourceProjectIds, templateVersionId, diagramSetIds, paradigmReferences])
    useEffect(() => {
        setResolvedReferences([])
        setActiveParadigmReferences([])
    }, [documentId])
    useEffect(() => {
        messagesRef.current = messages
    }, [messages])

    // 单 active proposal 信号：整文 proposal 可继续细修；replace_range 保持一次性。
    const hasPendingReview = messages.some((m) => m.status === 'ready')
    const hasRefinablePendingReview = messages.some(
        (m) =>
            m.status === 'ready' &&
            m.proposal &&
            m.proposal.status === 'pending' &&
            m.proposal.document_id === documentId &&
            !isRangeProposal(m.proposal),
    )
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

    const findPendingReview = (reqDocId: string): DocChatMessage | null => {
        return (
            [...messagesRef.current]
                .reverse()
                .find(
                    (m) =>
                        m.role === 'assistant' &&
                        m.status === 'ready' &&
                        m.proposal &&
                        m.proposal.status === 'pending' &&
                        m.proposal.document_id === reqDocId,
                ) ?? null
        )
    }

    const send = useCallback(
        async (goal: string, selection?: SelectionAnchor, command?: DocChatCommand) => {
            const text = goal.trim()
            const reqDocId = documentId
            if (!text || inflight.current || !reqDocId) return
            inflight.current = true
            const userId = nextId()
            const asstId = nextId()
            const rangeEdit = selection && selection.text.trim()
            const pendingReview = findPendingReview(reqDocId)
            const refinementBase =
                !rangeEdit && pendingReview?.proposal && !isRangeProposal(pendingReview.proposal)
                    ? pendingReview
                    : null
            setMessages((prev) => [
                ...prev,
                { id: userId, role: 'user', content: text },
                { id: asstId, role: 'assistant', content: t('workbench.doc.chat.generating'), status: 'generating' },
            ])
            setBusy(true)
            try {
                const {
                    sourceProjectIds: spIds,
                    templateVersionId: tvId,
                    diagramSetIds: dsIds,
                    paradigmReferences: selectedParadigmReferences = [],
                } = attachRef.current
                const serializedParadigmReferences = serializeParadigmReferences(selectedParadigmReferences)
                setActiveParadigmReferences(selectedParadigmReferences)
                setResolvedReferences([])
                let planGoal = text
                let planOperationIntent: DocCreationOperationIntent = rangeEdit ? 'replace_range' : operationIntent
                if (pendingReview?.proposal) {
                    patch(pendingReview.id, { status: 'applying', error: undefined })
                    try {
                        await api.docCreation.rejectProposal(pendingReview.proposal.id)
                        patch(pendingReview.id, { status: 'rejected', error: undefined })
                    } catch (e) {
                        patch(pendingReview.id, { status: 'ready', error: errText(e) })
                        throw e
                    }
                    if (!mounted.current || docIdRef.current !== reqDocId) return
                }
                if (refinementBase?.proposal) {
                    planGoal = buildRefinementGoal(refinementBase.proposal.preview_markdown, text)
                    planOperationIntent = 'rewrite_document'
                }
                // ADR 0015 切片 2：把本轮 @ 上下文表达成结构化 references[]（kind:
                // codeset / writing_paradigm / diagram_set），与既有显式字段并存发出
                // （后端 mergeReferencesIntoPlanReq 取并集、幂等）。这样 Plan 请求在线
                // 上携带结构化引用契约，同时不破坏既有 source_project_ids 等字段链。
                const references: ComposerReference[] = [
                    ...(spIds ?? []).map((id) => ({ kind: 'codeset' as const, id })),
                    ...(tvId ? [{ kind: 'writing_paradigm' as const, id: tvId }] : []),
                    ...(dsIds ?? []).map((id) => ({ kind: 'diagram_set' as const, id })),
                ]
                // 有选区 → replace_range 精准编辑（选区经 plan_json.selection_anchor，后端锚定），不参与上一版细修。
                const plan = await api.docCreation.createPlan({
                    goal: planGoal,
                    target_document_id: reqDocId,
                    operation_intent: planOperationIntent,
                    output_language: outputLanguage,
                    apply_mode: 'confirm',
                    ...(spIds && spIds.length ? { source_project_ids: spIds } : {}),
                    ...(tvId ? { document_template_version_id: tvId } : {}),
                    ...(references.length ? { references } : {}),
                    ...(serializedParadigmReferences.length
                        ? { paradigm_references: serializedParadigmReferences }
                        : {}),
                    ...(command?.skillSlug ? { command: { skill_slug: command.skillSlug } } : {}),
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
                        : dsIds && dsIds.length
                          ? { plan_json: { diagram_set_ids: dsIds } }
                        : {}),
                })
                const gen = await api.docCreation.generatePlan(plan.id)
                // stale 守卫：请求途中文档被切换则丢弃（不串到别的文档）
                if (!mounted.current || docIdRef.current !== reqDocId) return
                const p = gen.proposal
                setResolvedReferences(gen.resolved_references ?? [])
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

    return {
        messages,
        busy,
        send,
        accept,
        reject,
        hasPendingReview,
        hasRefinablePendingReview,
        resolvedReferences,
        activeParadigmReferences,
    }
}
