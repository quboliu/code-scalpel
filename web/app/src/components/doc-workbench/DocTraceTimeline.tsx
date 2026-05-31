'use client'

import { Brain, Check, Clock, Loader2, Wrench, X } from 'lucide-react'
import type { DocCreationTraceStep } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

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
                        <>
                            <Wrench className="mt-0.5 h-3 w-3 shrink-0 text-sky-500" />
                            <span className="flex-1">
                                <code className="rounded bg-sky-50 px-1 py-0.5 text-[11px] text-sky-700">
                                    {s.tool_name || 'tool'}
                                </code>
                                <StatusIcon status={s.status} />
                                {s.duration_ms > 0 && (
                                    <span className="ml-1 text-[10px] text-neutral-400">{s.duration_ms}ms</span>
                                )}
                            </span>
                        </>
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
