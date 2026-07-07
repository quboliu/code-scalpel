'use client'

import { Check, GitFork, Loader2, Send, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ENGINES } from './EngineBadge'
import { SourceDiagramPickerDialog } from './SourceDiagramPickerDialog'

export type DistillState =
    | { phase: 'idle' }
    | { phase: 'picking' }  // 选源图中
    | { phase: 'distilling' }
    | { phase: 'review'; candidateMarkdown: string; notice: string }

export function DiagramParadigmDistillRail({
    effectiveEngine,
    paradigmId,
    distillEngine,
    onDistillEngineChange,
    distillGoal,
    onDistillGoalChange,
    distillSourceIds,
    onDistillSourceIdsChange,
    sourceEngineError,
    distillState,
    distillMessages,
    isPending,
    onDistill,
    onAcceptCandidate,
    onDiscardCandidate,
}: {
    effectiveEngine: string
    paradigmId: string | null
    distillEngine: string
    onDistillEngineChange: (engine: string) => void
    distillGoal: string
    onDistillGoalChange: (goal: string) => void
    distillSourceIds: string[]
    onDistillSourceIdsChange: (ids: string[], engineError: string | null) => void
    sourceEngineError: string | null
    distillState: DistillState
    distillMessages: Array<{ role: 'user' | 'assistant'; content: string }>
    isPending: boolean
    onDistill: () => void
    onAcceptCandidate: () => void
    onDiscardCandidate: () => void
}) {
    const isReviewing = distillState.phase === 'review'
    const isDistilling = distillState.phase === 'distilling' || isPending

    return (
        <div className="flex h-full flex-col">
            {/* 顶部标题 */}
            <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-neutral-800">蒸馏工作室</span>
            </div>

            {/* 候选范式待评审 */}
            {isReviewing && (
                <div className="border-b border-amber-200 bg-amber-50 px-3 py-3">
                    <p className="text-sm font-semibold text-amber-900">候选图范式待评审</p>
                    {distillState.phase === 'review' && distillState.notice && (
                        <p className="mt-1 text-xs text-amber-700">{distillState.notice}</p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                        <Button type="button" size="sm" onClick={onAcceptCandidate} className="gap-1.5">
                            <Check className="h-3.5 w-3.5" />
                            采纳到编辑器
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={onDiscardCandidate}>
                            丢弃
                        </Button>
                    </div>
                </div>
            )}

            {/* 消息记录 */}
            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-3 p-3">
                    {distillMessages.length === 0 ? (
                        <div className="flex h-24 flex-col items-center justify-center gap-2 px-4 text-center">
                            <GitFork className="h-7 w-7 text-neutral-300" />
                            <p className="text-xs text-neutral-400">选源图 → 输入目标 → 蒸馏图范式</p>
                        </div>
                    ) : (
                        distillMessages.map((msg, i) => (
                            <div
                                key={i}
                                className={
                                    msg.role === 'user'
                                        ? 'flex justify-end'
                                        : 'rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3'
                                }
                            >
                                {msg.role === 'user' ? (
                                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3.5 py-2 text-sm text-white">
                                        {msg.content}
                                    </div>
                                ) : (
                                    <p className="text-sm leading-relaxed text-neutral-800">{msg.content}</p>
                                )}
                            </div>
                        ))
                    )}
                    {isDistilling && (
                        <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3 text-sm text-neutral-500">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在蒸馏，LLM 调用可能需要 30-90 秒…
                        </div>
                    )}
                </div>
            </ScrollArea>

            {/* 操控区 */}
            <div className="border-t border-black/[0.06] p-3 space-y-2">
                {/* 引擎选择（仅新建范式时可改；编辑现有范式时固定为该范式引擎） */}
                <div className="flex items-center gap-2">
                    <span className="text-[11px] text-neutral-500 shrink-0">目标引擎</span>
                    <select
                        value={distillEngine}
                        onChange={(e) => {
                            onDistillEngineChange(e.target.value)
                            // 切换引擎时清空已选源图（同引擎强校验）
                            onDistillSourceIdsChange([], null)
                        }}
                        disabled={Boolean(paradigmId)}
                        className="flex-1 h-7 rounded-md border border-border/60 bg-background px-2 text-xs text-neutral-700 focus:outline-none disabled:opacity-60"
                        title={paradigmId ? `此图范式已锁定为 ${effectiveEngine} 引擎` : '选择蒸馏目标引擎'}
                    >
                        {ENGINES.map((eng) => (
                            <option key={eng} value={eng}>{eng}</option>
                        ))}
                    </select>
                </div>

                {/* 选源图（同引擎） */}
                <SourceDiagramPickerDialog
                    engine={distillEngine}
                    selectedIds={distillSourceIds}
                    onChange={(ids, err) => onDistillSourceIdsChange(ids, err)}
                />
                {sourceEngineError && (
                    <p className="text-[11px] text-rose-600">{sourceEngineError}</p>
                )}

                {/* 目标说明 */}
                <div className="flex items-end gap-2 rounded-xl border border-black/10 bg-white p-2 focus-within:border-blue-300">
                    <textarea
                        rows={3}
                        value={distillGoal}
                        disabled={isDistilling}
                        onChange={(e) => onDistillGoalChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                onDistill()
                            }
                        }}
                        placeholder="描述要提炼的图范式目标方向（可选）"
                        className="min-h-0 flex-1 resize-none bg-transparent px-1 text-sm text-neutral-700 placeholder:text-neutral-300 focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={onDistill}
                        disabled={distillSourceIds.length === 0 || isDistilling || Boolean(sourceEngineError)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white transition hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400"
                    >
                        {isDistilling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
                <p className="text-[11px] text-neutral-400">
                    {distillSourceIds.length > 0
                        ? `已选 ${distillSourceIds.length} 张 ${distillEngine} 源图`
                        : `未选源图（请先点「浏览 ${distillEngine} 图」选择）`}
                </p>
            </div>
        </div>
    )
}
