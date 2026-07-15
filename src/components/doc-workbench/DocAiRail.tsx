'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
    AlertTriangle,
    Check,
    ChevronDown,
    ChevronRight,
    Loader2,
    ListTree,
    MessageSquarePlus,
    Quote,
    Send,
    Sparkles,
    X,
} from 'lucide-react'
import { api, type DocCreationProposal, type DocCreationTraceStep } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import {
    Composer,
    isParadigmComposerReference,
    type ComposerCommand,
    type ComposerReference,
} from '@/components/composer'
import { type DocContextValue } from './DocContextTray'
import { buildDocRegistry } from './docRegistry'
import { DocTraceTimeline } from './DocTraceTimeline'
import type { DocChatCommand, DocChatMessage, SelectionAnchor } from './useDocCreationChat'

/**
 * AI 创作助手副栏（S-3 + S-5）。纯展示组件——对话状态与 doc-creation 闭环由
 * DocWorkbenchShell 持有的 useDocCreationChat 统一编排（shell 据 ready proposal
 * 驱动主区行内 diff），rail 只负责消息流 + composer + @ 上下文托盘。
 * S-3 助手卡内仍保留 preview/采纳/拒绝；S-5 起主区同时显示行内 diff（整体采纳）。
 */

export interface DocAiRailProps {
    documentId: string | null
    messages: DocChatMessage[]
    busy: boolean
    /** 有未处理的 ready proposal——composer 仍可发送，发送即基于上一版细修。 */
    hasPendingReview?: boolean
    /** 当前 pending proposal 可按整文细修语义继续发送。 */
    hasRefinablePendingReview?: boolean
    onSend: (goal: string, selection?: SelectionAnchor, command?: DocChatCommand) => void
    onAccept: (msgId: string, proposal: DocCreationProposal) => void
    onReject: (msgId: string, proposal: DocCreationProposal) => void
    context: DocContextValue
    onContextChange: (c: DocContextValue) => void
    paradigmReferences: ComposerReference[]
    onParadigmReferencesChange: (references: ComposerReference[]) => void
    /** F2：选区引用（含上下文锚点），显示在 composer 上方；发送时走 replace_range。 */
    quotedContext?: SelectionAnchor | null
    onClearQuote?: () => void
}

export function DocAiRail({
    documentId,
    messages,
    busy,
    hasPendingReview = false,
    hasRefinablePendingReview = false,
    onSend,
    onAccept,
    onReject,
    context,
    onContextChange,
    paradigmReferences,
    onParadigmReferencesChange,
    quotedContext,
    onClearQuote,
}: DocAiRailProps) {
    const { locale, t } = useI18n()
    const [draft, setDraft] = useState('')
    // ADR 0015 切片 2：本轮 arm 的 / 命令（skill 命令落模式 chip）。
    const [command, setCommand] = useState<ComposerCommand | null>(null)
    const listRef = useRef<HTMLDivElement | null>(null)
    const composerDisabled = !documentId || busy || (hasPendingReview && (!hasRefinablePendingReview || !!quotedContext))
    const pendingReviewHint =
        hasRefinablePendingReview && !quotedContext
            ? locale === 'zh'
                ? '发送将基于上一版继续调整'
                : 'Send to continue refining the previous version'
            : t('workbench.doc.rail.pendingReview')

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages])

    // DocContextValue ↔ ComposerReference[] 映射（reconciliation：共享 Composer 的
    // @ 引用接管旧 DocContextTray 的「挂源项目 / 模板 / 图集」，既有数据链不变）。
    //   codeset ↔ context.projects、diagram_set ↔ context.diagramSets、
    //   writing_paradigm ↔ context.template（单选）。
    const references = useMemo<ComposerReference[]>(
        () => [
            ...context.projects.map((p) => ({ kind: 'codeset' as const, id: p.id, label: p.name })),
            ...context.diagramSets.map((d) => ({ kind: 'diagram_set' as const, id: d.id, label: d.name })),
            ...(context.template
                ? [{ kind: 'writing_paradigm' as const, id: context.template.id, label: context.template.name }]
                : []),
            ...paradigmReferences,
        ],
        [context, paradigmReferences],
    )

    const handleReferencesChange = (next: ComposerReference[]) => {
        // 反向映射回 DocContextValue（writing_paradigm 单选：取最后一个）。
        const projects = next
            .filter((r) => r.kind === 'codeset')
            .map((r) => ({ id: r.id, name: r.label ?? r.id }))
        const diagramSets = next
            .filter((r) => r.kind === 'diagram_set')
            .map((r) => ({ id: r.id, name: r.label ?? r.id }))
        const paradigms = next.filter((r) => r.kind === 'writing_paradigm')
        const template = paradigms.length
            ? { id: paradigms[paradigms.length - 1].id, name: paradigms[paradigms.length - 1].label ?? paradigms[paradigms.length - 1].id }
            : null
        onContextChange({ projects, diagramSets, template })
        onParadigmReferencesChange(next.filter(isParadigmComposerReference))
    }

    const docRegistry = useMemo(
        () =>
            buildDocRegistry({
                labels: {
                    codeset: t('composer.kind.codeset'),
                    diagramSet: t('composer.kind.diagram_set'),
                    writingParadigm: t('composer.kind.writing_paradigm'),
                    cmdClear: t('workbench.doc.cmd.clear'),
                },
                paradigmReferences: {
                    labels: {
                        paradigmKind: t('composer.kind.paradigm'),
                        assetKind: t('composer.kind.asset'),
                        paradigmSection: t('composer.paradigmPicker.ownedGroup'),
                        assetSection: t('composer.paradigmPicker.linkedAssetGroup'),
                        paradigmBrowseTab: t('composer.paradigmPicker.paradigmTab'),
                        assetBrowseTab: t('composer.paradigmPicker.assetTab'),
                    },
                    formatAssetSubtitle: (count) =>
                        t('composer.paradigmPicker.assetChip', { count }),
                },
                // /clear 暂为占位（doc 暂无清空对话动作）：落 chip，不强行消费。
            }),
        [t],
    )

    const submit = () => {
        if (!draft.trim() || composerDisabled) return
        // F2：有选区 → 作为锚点走 replace_range 精准编辑（不再把引用拼进 goal 文本）
        // ADR 0015：本轮 @ 引用经 context 已进 createPlan；/ 命令经第三参传后端 arm-the-turn。
        const cmd: DocChatCommand | undefined = command?.skillSlug ? { skillSlug: command.skillSlug } : undefined
        onSend(draft, quotedContext ?? undefined, cmd)
        setDraft('')
        setCommand(null)
        onClearQuote?.()
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-black/[0.06] bg-white px-4 py-3">
                <Sparkles className="h-4 w-4 text-neutral-700" />
                <span className="text-sm font-semibold text-neutral-800">{t('workbench.doc.rail.title')}</span>
            </div>

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-auto px-3 py-4">
                {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                        <MessageSquarePlus className="h-8 w-8 text-neutral-300" />
                        <p className="text-sm text-neutral-400">{t('workbench.doc.rail.emptyTitle')}</p>
                        <p className="text-xs text-neutral-300">{t('workbench.doc.rail.emptyHint')}</p>
                    </div>
                ) : (
                    messages.map((m) => (
                        <MessageRow key={m.id} message={m} onAccept={onAccept} onReject={onReject} />
                    ))
                )}
            </div>

            <div className="border-t border-black/[0.06] bg-white p-3">
                {!documentId && (
                    <p className="mb-2 rounded-full border border-black/[0.08] bg-neutral-50 px-3 py-1.5 text-center text-xs text-neutral-500">{t('workbench.doc.rail.noDocSelected')}</p>
                )}
                {documentId && hasPendingReview && (
                    <p className="mb-2 rounded-full border border-black/[0.08] bg-neutral-50 px-3 py-1.5 text-center text-xs text-neutral-500">{pendingReviewHint}</p>
                )}
                {quotedContext && (
                    <div className="mt-2 flex items-start gap-2 rounded-xl border border-black/[0.08] bg-neutral-50 px-2.5 py-1.5">
                        <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-500" />
                        <span className="line-clamp-2 flex-1 text-xs leading-5 text-neutral-600">{quotedContext.text}</span>
                        <button
                            type="button"
                            onClick={onClearQuote}
                            className="shrink-0 text-neutral-400 hover:text-neutral-600"
                            title={t('workbench.doc.rail.clearQuote')}
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}
                {/* ADR 0015 切片 2：共享 Composer（@ 引用 / 命令）取代旧 textarea + DocContextTray */}
                <div className="mt-2 flex items-end gap-2 rounded-xl border border-black/[0.08] bg-white p-2 focus-within:border-black/20 focus-within:ring-2 focus-within:ring-black/[0.04]">
                    <div className="min-w-0 flex-1">
                        <Composer
                            registry={docRegistry}
                            value={draft}
                            references={references}
                            command={command}
                            onChange={setDraft}
                            onReferencesChange={handleReferencesChange}
                            onCommandChange={setCommand}
                            onSubmit={submit}
                            placeholder={t('workbench.doc.rail.composerPlaceholder')}
                            disabled={composerDisabled}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={submit}
                        disabled={!draft.trim() || composerDisabled}
                        className="mb-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:brightness-95 disabled:bg-neutral-200 disabled:text-neutral-400"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
            </div>
        </div>
    )
}

function MessageRow({
    message,
    onAccept,
    onReject,
}: {
    message: DocChatMessage
    onAccept: (msgId: string, proposal: DocCreationProposal) => void
    onReject: (msgId: string, proposal: DocCreationProposal) => void
}) {
    const { t } = useI18n()
    // S-6：内联 agent 过程（lazy 拉 trace）
    const [traceOpen, setTraceOpen] = useState(false)
    const [steps, setSteps] = useState<DocCreationTraceStep[] | null>(null)
    const [loadingTrace, setLoadingTrace] = useState(false)
    const [traceError, setTraceError] = useState<string | null>(null)
    const mountedRow = useRef(true)
    useEffect(() => {
        mountedRow.current = true
        return () => {
            mountedRow.current = false
        }
    }, [])
    const proposalId = message.proposal?.id

    // 失败不缓存空 steps（保持 null 可重试）+ mounted guard（codex S-6 复审 #1/#2）
    const loadTrace = async () => {
        if (!proposalId || loadingTrace) return
        setLoadingTrace(true)
        setTraceError(null)
        try {
            const trace = await api.docCreation.getProposalTrace(proposalId)
            if (mountedRow.current) setSteps(trace.steps)
        } catch (e) {
            if (mountedRow.current) setTraceError(e instanceof Error ? e.message : String(e))
        } finally {
            if (mountedRow.current) setLoadingTrace(false)
        }
    }

    const toggleTrace = () => {
        const next = !traceOpen
        setTraceOpen(next)
        if (next && steps === null && !loadingTrace) void loadTrace()
    }

    if (message.role === 'user') {
        return (
            <div className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3.5 py-2 text-sm text-white">
                    {message.content}
                </div>
            </div>
        )
    }

    return (
        <div className="rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3">
            {(message.status === 'generating' || message.status === 'applying') && (
                <div className="flex items-center gap-2 text-sm text-neutral-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {message.status === 'applying' ? t('workbench.doc.rail.processing') : message.content}
                </div>
            )}

            {message.status === 'ready' && message.proposal && (
                <div className="space-y-2.5">
                    <p className="text-sm font-medium text-neutral-800">{message.content}</p>
                    <div className="max-h-56 overflow-auto rounded-lg border border-black/[0.06] bg-neutral-50 p-3">
                        <MarkdownView markdown={message.proposal.preview_markdown} compact />
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onAccept(message.id, message.proposal!)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:brightness-95"
                        >
                            <Check className="h-3.5 w-3.5" />
                            {t('workbench.doc.rail.accept')}
                        </button>
                        <button
                            type="button"
                            onClick={() => onReject(message.id, message.proposal!)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
                        >
                            <X className="h-3.5 w-3.5" />
                            {t('workbench.doc.rail.reject')}
                        </button>
                    </div>
                    {message.error && <p className="text-xs text-rose-600">{message.error}</p>}
                </div>
            )}

            {message.status === 'applied' && (
                <p className="inline-flex items-center gap-1.5 text-sm text-emerald-600">
                    <Check className="h-4 w-4" />
                    {t('workbench.doc.rail.applied')}
                </p>
            )}
            {message.status === 'rejected' && <p className="text-sm text-neutral-400">{t('workbench.doc.rail.rejected')}</p>}
            {message.status === 'conflicted' && (
                <p className="inline-flex items-center gap-1.5 text-sm text-destructive">
                    <AlertTriangle className="h-4 w-4" />
                    {message.content || t('workbench.doc.rail.conflictedFallback')}
                </p>
            )}
            {message.status === 'error' && (
                <p className="text-sm text-rose-600">{t('workbench.doc.rail.genFailed')}{message.error}</p>
            )}

            {/* S-6：内联 agent 过程（DLP/搜索/分析等 tool 在此以活动露出，无面板）*/}
            {proposalId && message.status !== 'generating' && (
                <div className="mt-2 border-t border-black/[0.04] pt-2">
                    <button
                        type="button"
                        onClick={toggleTrace}
                        className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-600"
                    >
                        {traceOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        <ListTree className="h-3 w-3" />
                        {t('workbench.doc.rail.viewProcess')}
                    </button>
                    {traceOpen && (
                        <div className="mt-2 max-h-60 overflow-auto rounded-lg bg-neutral-50 p-2">
                            {loadingTrace ? (
                                <div className="flex items-center gap-2 px-1 py-2 text-xs text-neutral-400">
                                    <Loader2 className="h-3 w-3 animate-spin" /> {t('workbench.doc.rail.loadingProcess')}
                                </div>
                            ) : traceError ? (
                                <div className="px-1 py-2 text-xs text-rose-600">
                                    {t('workbench.doc.rail.processLoadFailed')}
                                    <button
                                        type="button"
                                        onClick={() => void loadTrace()}
                                        className="ml-2 rounded border border-rose-200 px-2 py-0.5 hover:bg-rose-50"
                                    >
                                        {t('common.retry')}
                                    </button>
                                </div>
                            ) : (
                                <DocTraceTimeline steps={steps ?? []} />
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default DocAiRail
