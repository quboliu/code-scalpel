'use client'

import { useCallback, useEffect, useReducer, useRef } from 'react'
import { api } from '@/lib/api'
import type {
    AgentStreamState,
    LiveStep,
    AgentNode,
    ToolUseEventData,
    ToolResultEventData,
    ContextCompactEventData,
    ThinkingDeltaEventData,
    ToolUseSummaryEventData,
    MaxTokensContinueEventData,
    ReactiveCompactEventData,
    MemoryRecallEventData,
    AgentMessage,
    ContentBlock,
} from '@/lib/types/agent'
import { initialStreamState } from '@/lib/types/agent'

// ---------------------------------------------------------------------------
// Reducer — handles both legacy (Planner) and new (native tool_use) events
// ---------------------------------------------------------------------------

type StreamAction =
    | { type: 'START' }
    | { type: 'STREAM_END' }
    | { type: 'STREAM_ERROR'; payload: string }
    | { type: 'RESET' }
    // Legacy events (Planner mode)
    | { type: 'step_start'; payload: Record<string, unknown> }
    | { type: 'step_complete'; payload: Record<string, unknown> }
    | { type: 'session_done'; payload: Record<string, unknown> }
    | { type: 'error'; payload: Record<string, unknown> }
    // New events (native tool_use mode)
    | { type: 'tool_use'; payload: ToolUseEventData }
    | { type: 'tool_result'; payload: ToolResultEventData }
    | { type: 'text_delta'; payload: { text: string } }
    // Sub-agent events
    | { type: 'agent_spawn'; payload: Record<string, unknown> }
    | { type: 'agent_done'; payload: Record<string, unknown> }
    // Context management
    | { type: 'context_compact'; payload: ContextCompactEventData }
    | { type: 'reactive_compact'; payload: ReactiveCompactEventData }
    // Thinking
    | { type: 'thinking_delta'; payload: ThinkingDeltaEventData }
    // Tool use summary
    | { type: 'tool_use_summary'; payload: ToolUseSummaryEventData }
    // Recovery
    | { type: 'max_tokens_continue'; payload: MaxTokensContinueEventData }
    // Streaming tool start (during LLM streaming)
    | { type: 'tool_use_start'; payload: { tool_use_id: string; tool_name: string } }
    // Memory recall
    | { type: 'memory_recall'; payload: MemoryRecallEventData }
    // Artifact
    | { type: 'SET_ARTIFACT'; payload: string }

function streamReducer(state: AgentStreamState, action: StreamAction): AgentStreamState {
    switch (action.type) {
        case 'START':
            return { ...initialStreamState, status: 'connecting' }

        case 'RESET':
            return { ...initialStreamState }

        case 'STREAM_END':
            if (state.status === 'running' || state.status === 'connecting') {
                return { ...state, status: state.result ? 'done' : 'failed' }
            }
            return state

        case 'STREAM_ERROR':
            return { ...state, status: 'failed', error: action.payload }

        // === Legacy Planner mode events ===

        case 'step_start': {
            const d = action.payload
            const newStep: LiveStep = {
                step_number: d.step_number as number,
                step_type: d.step_type as string,
                tool_name: d.tool_name as string | undefined,
                reasoning: d.reasoning as string | undefined,
                status: 'running',
            }
            return {
                ...state,
                status: 'running',
                steps: [...state.steps, newStep],
            }
        }

        case 'step_complete': {
            const d = action.payload
            return {
                ...state,
                steps: state.steps.map(s =>
                    s.step_number === (d.step_number as number)
                        ? {
                            ...s,
                            status: d.status as string,
                            duration_ms: d.duration_ms as number,
                            output: d.output as string | undefined,
                        }
                        : s
                ),
            }
        }

        case 'session_done': {
            const d = action.payload
            return {
                ...state,
                status: (d.status as string) === 'success' ? 'done' : 'failed',
                result: (d.result as string) || null,
                error: (d.error_message as string) || null,
            }
        }

        case 'error': {
            const d = action.payload
            return {
                ...state,
                status: 'failed',
                error: (d.error_message as string) || (d.error as string) || 'Unknown error',
            }
        }

        // === Native tool_use mode events ===

        case 'tool_use': {
            const tu = action.payload
            const newMap = new Map(state.toolUses)
            newMap.set(tu.tool_use_id, tu)

            // Also add as a LiveStep for unified rendering
            const stepNum = state.steps.length + 1
            const newStep: LiveStep = {
                step_number: stepNum,
                step_type: 'act',
                tool_name: tu.tool_name,
                status: 'running',
            }

            return {
                ...state,
                status: 'running',
                toolUses: newMap,
                steps: [...state.steps, newStep],
            }
        }

        case 'tool_result': {
            const tr = action.payload
            const newMap = new Map(state.toolResults)
            newMap.set(tr.tool_use_id, tr)

            // Update the corresponding LiveStep
            const toolUse = state.toolUses.get(tr.tool_use_id)
            const toolName = toolUse?.tool_name

            return {
                ...state,
                toolResults: newMap,
                steps: state.steps.map(s =>
                    s.tool_name === toolName && s.status === 'running'
                        ? {
                            ...s,
                            status: tr.is_error ? 'failed' : 'success',
                            duration_ms: tr.duration_ms,
                            output: tr.result,
                        }
                        : s
                ),
            }
        }

        case 'text_delta':
            return {
                ...state,
                status: 'running',
                textDelta: state.textDelta + action.payload.text,
            }

        // === Sub-agent events ===

        case 'agent_spawn': {
            const d = action.payload
            const newAgent: AgentNode = {
                id: d.child_id as string,
                parentId: d.parent_id as string,
                sessionId: '',
                status: 'running',
                prompt: d.prompt as string,
                children: [],
                steps: [],
            }
            return {
                ...state,
                agents: [...state.agents, newAgent],
            }
        }

        case 'agent_done': {
            const d = action.payload
            return {
                ...state,
                agents: state.agents.map(a =>
                    a.id === (d.agent_id as string)
                        ? {
                            ...a,
                            status: (d.status as string) === 'done' ? 'done' as const : 'failed' as const,
                            result: d.result as string,
                        }
                        : a
                ),
            }
        }

        // === Context compression ===

        case 'context_compact':
            return {
                ...state,
                compactEvents: [...state.compactEvents, action.payload],
            }

        case 'reactive_compact':
            return {
                ...state,
                compactEvents: [...state.compactEvents, {
                    strategy: 'reactive',
                    before_tokens: 0,
                    after_tokens: 0,
                }],
            }

        // === Thinking ===

        case 'thinking_delta':
            return {
                ...state,
                status: 'running',
                thinkingDelta: state.thinkingDelta + action.payload.text,
            }

        // === Tool use summary ===

        case 'tool_use_summary':
            return {
                ...state,
                toolUseSummaries: [...state.toolUseSummaries, action.payload.summary],
            }

        // === Recovery ===

        case 'max_tokens_continue':
            return {
                ...state,
                maxTokensRecoveryCount: action.payload.recovery_count,
            }

        // === Streaming tool start ===

        case 'tool_use_start': {
            const d = action.payload
            const stepNum = state.steps.length + 1
            return {
                ...state,
                status: 'running',
                steps: [...state.steps, {
                    step_number: stepNum,
                    step_type: 'act',
                    tool_name: d.tool_name,
                    status: 'running',
                } as LiveStep],
            }
        }

        // === Memory recall ===

        case 'memory_recall':
            return {
                ...state,
                memoryRecalls: [...state.memoryRecalls, action.payload],
            }

        // === Artifact ===

        case 'SET_ARTIFACT':
            return { ...state, artifactId: action.payload }

        default:
            return state
    }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * useAgentStream — unified SSE stream hook for Agent sessions.
 *
 * Handles both legacy Planner events (step_start/step_complete/session_done)
 * and new native tool_use events (tool_use/tool_result/text_delta).
 *
 * Usage:
 *   const { state, start, reset } = useAgentStream()
 *   // Start streaming for a session:
 *   start(sessionId)
 *   // Access state:
 *   state.steps, state.textDelta, state.result, state.agents, etc.
 */
export function useAgentStream() {
    const [state, dispatch] = useReducer(streamReducer, initialStreamState)
    const abortRef = useRef<AbortController | null>(null)

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            abortRef.current?.abort()
        }
    }, [])

    const start = useCallback(async (sessionId: string) => {
        // Abort any existing stream
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller

        dispatch({ type: 'START' })

        try {
            for await (const { event, data } of api.agent.stream(sessionId)) {
                if (controller.signal.aborted) break

                const d = data as Record<string, unknown>
                switch (event) {
                    case 'step_start':
                    case 'step_complete':
                    case 'session_done':
                    case 'error':
                        dispatch({ type: event, payload: d })
                        break
                    case 'tool_use':
                        dispatch({ type: 'tool_use', payload: d as unknown as ToolUseEventData })
                        break
                    case 'tool_result':
                        dispatch({ type: 'tool_result', payload: d as unknown as ToolResultEventData })
                        break
                    case 'text_delta':
                        dispatch({ type: 'text_delta', payload: d as { text: string } })
                        break
                    case 'agent_spawn':
                        dispatch({ type: 'agent_spawn', payload: d })
                        break
                    case 'agent_done':
                        dispatch({ type: 'agent_done', payload: d })
                        break
                    case 'context_compact':
                        dispatch({ type: 'context_compact', payload: d as unknown as ContextCompactEventData })
                        break
                    case 'reactive_compact':
                        dispatch({ type: 'reactive_compact', payload: d as unknown as ReactiveCompactEventData })
                        break
                    case 'thinking_delta':
                        dispatch({ type: 'thinking_delta', payload: d as unknown as ThinkingDeltaEventData })
                        break
                    case 'tool_use_summary':
                        dispatch({ type: 'tool_use_summary', payload: d as unknown as ToolUseSummaryEventData })
                        break
                    case 'max_tokens_continue':
                        dispatch({ type: 'max_tokens_continue', payload: d as unknown as MaxTokensContinueEventData })
                        break
                    case 'tool_use_start':
                        dispatch({ type: 'tool_use_start', payload: d as { tool_use_id: string; tool_name: string } })
                        break
                    case 'memory_recall':
                        dispatch({ type: 'memory_recall', payload: d as unknown as MemoryRecallEventData })
                        break
                }
            }
        } catch (err: unknown) {
            if (!controller.signal.aborted) {
                dispatch({ type: 'STREAM_ERROR', payload: (err as Error)?.message || 'Stream failed' })
            }
        } finally {
            if (!controller.signal.aborted) {
                dispatch({ type: 'STREAM_END' })
            }
        }

        // Fetch final session state for artifact_id
        try {
            const sess = await api.agent.getSession(sessionId)
            if (sess.artifact_id) {
                dispatch({ type: 'SET_ARTIFACT', payload: sess.artifact_id })
            }
        } catch {
            // ignore
        }
    }, [])

    const reset = useCallback(() => {
        abortRef.current?.abort()
        dispatch({ type: 'RESET' })
    }, [])

    const stop = useCallback(() => {
        abortRef.current?.abort()
    }, [])

    return { state, start, reset, stop }
}
