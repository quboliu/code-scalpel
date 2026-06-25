'use client'

import { Brain, Check, Clock, Loader2, Wrench, X } from 'lucide-react'
import { useState } from 'react'
import type { DocCreationTraceStep } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

const TOOL_SUMMARY_PREVIEW_LENGTH = 120

/** act 步状态图标：显式映射，避免非 failed 一律当成功（codex S-6 复审 #4）。 */
function StatusIcon({ status }: { status: string }) {
    switch (status) {
        case 'success':
            return <Check className="ml-1 inline h-3 w-3 text-emerald-500" />
        case 'failed':
        case 'error':
            return <X className="ml-1 inline h-3 w-3 text-rose-500" />
        case 'running':
            return <Loader2 className="ml-1 inline h-3 w-3 animate-spin text-sky-500" />
        case 'pending':
            return <Clock className="ml-1 inline h-3 w-3 text-neutral-400" />
        default:
            return <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-neutral-300 align-middle" />
    }
}

function getCollapsedToolText(value: string) {
    if (value.length <= TOOL_SUMMARY_PREVIEW_LENGTH) {
        return value
    }
    return `${value.slice(0, TOOL_SUMMARY_PREVIEW_LENGTH)}...`
}

function ToolPayloadSummary({ label, value, expanded }: { label: string; value: string; expanded: boolean }) {
    return (
        <div className="flex min-w-0 gap-1.5">
            <span className="mt-px w-9 shrink-0 text-[10px] leading-4 text-neutral-400">{label}</span>
            <code
                className={
                    expanded
                        ? 'min-w-0 flex-1 whitespace-pre-wrap break-all text-[11px] font-mono leading-4 text-neutral-500'
                        : 'line-clamp-2 min-w-0 flex-1 break-all text-[11px] font-mono leading-4 text-neutral-500'
                }
            >
                {expanded ? value : getCollapsedToolText(value)}
            </code>
        </div>
    )
}

function ActStep({ step }: { step: DocCreationTraceStep }) {
    const { t } = useI18n()
    const [expanded, setExpanded] = useState(false)
    const toolInput = step.tool_input ?? ''
    const toolOutput = step.tool_output ?? ''
    const hasToolInput = toolInput.trim().length > 0
    const hasToolOutput = toolOutput.trim().length > 0
    const hasToolPayload = hasToolInput || hasToolOutput

    return (
        <>
            <Wrench className="mt-0.5 h-3 w-3 shrink-0 text-sky-500" />
            <div className="min-w-0 flex-1">
                <div className="min-w-0">
                    <code className="rounded bg-sky-50 px-1 py-0.5 text-[11px] text-sky-700">
                        {step.tool_name || 'tool'}
                    </code>
                    <StatusIcon status={step.status} />
                    {step.duration_ms > 0 && (
                        <span className="ml-1 text-[10px] text-neutral-400">{step.duration_ms}ms</span>
                    )}
                </div>
                {hasToolPayload && (
                    <div className="mt-1 space-y-0.5 pl-1">
                        {hasToolInput && (
                            <ToolPayloadSummary
                                label={t('workbench.doc.trace.input')}
                                value={toolInput}
                                expanded={expanded}
                            />
                        )}
                        {hasToolOutput && (
                            <ToolPayloadSummary
                                label={t('workbench.doc.trace.output')}
                                value={toolOutput}
                                expanded={expanded}
                            />
                        )}
                        <button
                            type="button"
                            className="block text-[10px] leading-4 text-neutral-400 transition-colors hover:text-neutral-600"
                            aria-expanded={expanded}
                            onClick={() => setExpanded((value) => !value)}
                        >
                            {expanded
                                ? `${t('workbench.doc.trace.collapse')} ▴`
                                : `${t('workbench.doc.trace.expand')} ▾`}
                        </button>
                    </div>
                )}
            </div>
        </>
    )
}

/**
 * 内联 agent 过程时间线（S-6）。
 *
 * 把 doc-creation 的 proposal trace（ReAct 步骤）以 Claude Code 式内联活动呈现：
 *   - reason 步 → 思考行（灯泡 + reasoning）
 *   - act 步   → 工具调用 chip（tool_name + 成功/失败状态）
 * DLP / 网页搜索 / 项目发现等都是 agent 内置 tool，在此自然以 act 步露出——不再做面板。
 */

export interface DocTraceTimelineProps {
    steps: DocCreationTraceStep[]
}

export function DocTraceTimeline({ steps }: DocTraceTimelineProps) {
    const { t } = useI18n()
    if (!steps.length) {
        return <p className="px-1 py-2 text-xs text-neutral-400">{t('workbench.doc.trace.empty')}</p>
    }
    return (
        <ol className="space-y-1.5">
            {steps.map((s) => (
                <li key={s.step_number} className="flex items-start gap-2 text-xs leading-5">
                    {s.step_type === 'act' ? (
                        <ActStep step={s} />
                    ) : (
                        <>
                            <Brain className="mt-0.5 h-3 w-3 shrink-0 text-neutral-400" />
                            <span className="line-clamp-3 flex-1 text-neutral-500">{s.reasoning || s.step_type}</span>
                        </>
                    )}
                </li>
            ))}
        </ol>
    )
}

export default DocTraceTimeline
