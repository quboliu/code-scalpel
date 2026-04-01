'use client'

import {
    CircleCheck,
    CircleX,
    CircleDot,
    Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ToolCallCard } from './tool-call-card'
import { StreamingText } from './streaming-text'
import { AgentTree } from './agent-tree'
import { CompactIndicator } from './compact-indicator'
import type {
    AgentStreamState,
    LiveStep,
    ToolUseEventData,
    ToolResultEventData,
    AgentNode,
    ContextCompactEventData,
} from '@/lib/types/agent'

interface ExecutionTimelineProps {
    /** Full stream state from useAgentStream. */
    state: AgentStreamState
}

/**
 * ExecutionTimeline renders the agent's execution progress.
 *
 * It auto-detects whether the session is using:
 * - Native tool_use mode (toolUses map has entries) → rich ToolCallCard rendering
 * - Planner mode (only steps) → classic step list rendering
 *
 * Both modes are supported simultaneously for backward compatibility.
 */
export function ExecutionTimeline({ state }: ExecutionTimelineProps) {
    const hasToolUses = state.toolUses.size > 0
    const isStreaming = state.status === 'running' || state.status === 'connecting'

    return (
        <div className="space-y-2">
            {/* Streaming text output */}
            {state.textDelta && (
                <StreamingText text={state.textDelta} isStreaming={isStreaming} />
            )}

            {/* Tool calls — rich mode (native tool_use) or classic mode (Planner) */}
            {hasToolUses ? (
                <NativeToolUseView
                    toolUses={state.toolUses}
                    toolResults={state.toolResults}
                />
            ) : state.steps.length > 0 ? (
                <PlannerStepView steps={state.steps} />
            ) : null}

            {/* Sub-agent tree */}
            <AgentTree agents={state.agents} />

            {/* Context compression indicator */}
            <CompactIndicator events={state.compactEvents} />
        </div>
    )
}

// ---------------------------------------------------------------------------
// Native tool_use rendering
// ---------------------------------------------------------------------------

function NativeToolUseView({ toolUses, toolResults }: {
    toolUses: Map<string, ToolUseEventData>
    toolResults: Map<string, ToolResultEventData>
}) {
    const entries = Array.from(toolUses.entries())

    return (
        <div className="space-y-1.5">
            {entries.map(([id, tu]) => (
                <ToolCallCard
                    key={id}
                    toolUse={tu}
                    toolResult={toolResults.get(id)}
                />
            ))}
        </div>
    )
}

// ---------------------------------------------------------------------------
// Legacy Planner step rendering
// ---------------------------------------------------------------------------

function PlannerStepView({ steps }: { steps: LiveStep[] }) {
    return (
        <div className="space-y-0.5">
            {steps.map(step => (
                <StepRow key={step.step_number} step={step} />
            ))}
        </div>
    )
}

function StepRow({ step }: { step: LiveStep }) {
    const StatusIcon = step.status === 'success' ? CircleCheck
        : step.status === 'failed' ? CircleX
        : step.status === 'running' ? Loader2
        : CircleDot

    return (
        <div className="flex items-center gap-2 py-0.5">
            <StatusIcon className={cn(
                'h-3.5 w-3.5 shrink-0',
                step.status === 'success' && 'text-green-600',
                step.status === 'failed' && 'text-destructive',
                step.status === 'running' && 'text-blue-600 animate-spin',
            )} />
            <span className="text-xs font-medium">
                {step.tool_name || step.step_type || 'reasoning'}
            </span>
            {step.duration_ms != null && step.duration_ms > 0 && (
                <span className="ml-auto text-[11px] text-muted-foreground">
                    {step.duration_ms}ms
                </span>
            )}
        </div>
    )
}
