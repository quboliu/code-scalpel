/**
 * Agent type definitions — aligned with the refactored backend.
 *
 * These types mirror the Go types in pkg/agent/ and support both
 * the legacy Planner mode and the new native tool_use mode.
 */

// ---------------------------------------------------------------------------
// Tool metadata (Phase F1 — aligned with backend Tool interface)
// ---------------------------------------------------------------------------

/** Tool category — matches backend ToolCategory. */
export type ToolCategory = 'graph' | 'file' | 'meta' | 'generation'

/** Tool parameter definition — matches backend ToolParam. */
export interface ToolParam {
    name: string
    type: 'string' | 'integer' | 'array' | 'boolean'
    required: boolean
    description: string
    enum?: string[]
}

/**
 * Enhanced tool metadata — matches backend Tool interface.
 * Replaces the legacy ToolInfo type with richer self-describing metadata.
 */
export interface ToolMeta {
    name: string
    description: string
    category?: ToolCategory       // undefined for legacy ToolInfo compat
    parameters: ToolParam[]
    isReadOnly?: boolean          // undefined for legacy compat
    isConcurrencySafe?: boolean   // undefined for legacy compat
}

// ---------------------------------------------------------------------------
// Message model (Phase F2 — mirrors backend messages.go)
// ---------------------------------------------------------------------------

export type Role = 'system' | 'user' | 'assistant' | 'tool'

/** Content block within a message — can be text, tool_use, or tool_result. */
export interface ContentBlock {
    type: 'text' | 'tool_use' | 'tool_result'
    // type=text
    text?: string
    // type=tool_use
    id?: string                          // tool_use_id
    name?: string                        // tool name
    input?: Record<string, unknown>
    // type=tool_result
    tool_use_id?: string
    content?: string
    is_error?: boolean
}

/** A single message in the agent conversation. */
export interface AgentMessage {
    role: Role
    content: ContentBlock[]
    timestamp?: string
}

// ---------------------------------------------------------------------------
// SSE event types (Phase F2 — unified for Agent + QA)
// ---------------------------------------------------------------------------

/** Legacy step data (Planner mode). */
export interface LiveStep {
    step_number: number
    step_type: string
    tool_name?: string
    reasoning?: string
    status: string
    duration_ms?: number
    output?: string
}

/** Data for tool_use SSE event (native tool_use mode). */
export interface ToolUseEventData {
    tool_use_id: string
    tool_name: string
    args: Record<string, unknown>
}

/** Data for tool_result SSE event. */
export interface ToolResultEventData {
    tool_use_id: string
    result: string
    is_error: boolean
    duration_ms?: number
}

/** Data for text_delta SSE event. */
export interface TextDeltaEventData {
    text: string
}

/** Data for agent_spawn SSE event. */
export interface AgentSpawnEventData {
    child_id: string
    parent_id: string
    prompt: string
    allowed_tools?: string[]
}

/** Data for agent_done SSE event. */
export interface AgentDoneEventData {
    agent_id: string
    result: string
    status: 'done' | 'failed'
}

/** Data for context_compact SSE event. */
export interface ContextCompactEventData {
    strategy: string
    before_tokens: number
    after_tokens: number
}

/** Data for thinking_delta SSE event. */
export interface ThinkingDeltaEventData {
    text: string
}

/** Data for tool_use_summary SSE event. */
export interface ToolUseSummaryEventData {
    summary: string
}

/** Data for tool_use_start SSE event (streaming mode). */
export interface ToolUseStartEventData {
    tool_use_id: string
    tool_name: string
}

/** Data for max_tokens_continue SSE event. */
export interface MaxTokensContinueEventData {
    recovery_count: number
}

/** Data for reactive_compact SSE event. */
export interface ReactiveCompactEventData {
    reason: string
}

/** Data for memory_recall SSE event. */
export interface MemoryRecallEventData {
    count: number
    memories: Array<{
        id: string
        type: string
        title: string
        content: string
        project_id: string
        tags?: string[]
        use_count: number
    }>
}

// ---------------------------------------------------------------------------
// Agent tree (Phase F4)
// ---------------------------------------------------------------------------

/** Node in the agent execution tree. */
export interface AgentNode {
    id: string
    parentId: string | null
    sessionId: string
    status: 'idle' | 'running' | 'done' | 'failed'
    prompt: string
    result?: string
    children: AgentNode[]
    steps: LiveStep[]
}

// ---------------------------------------------------------------------------
// Stream state (for useAgentStream hook)
// ---------------------------------------------------------------------------

/** Unified state managed by useAgentStream. */
export interface AgentStreamState {
    status: 'idle' | 'connecting' | 'running' | 'done' | 'failed'
    // Legacy Planner mode
    steps: LiveStep[]
    // Native tool_use mode
    messages: AgentMessage[]
    toolUses: Map<string, ToolUseEventData>      // Indexed by tool_use_id
    toolResults: Map<string, ToolResultEventData> // Indexed by tool_use_id
    // Streaming text
    textDelta: string
    // Thinking text (extended thinking)
    thinkingDelta: string
    // Sub-agents
    agents: AgentNode[]
    // Context compression
    compactEvents: ContextCompactEventData[]
    // Tool use summaries
    toolUseSummaries: string[]
    // Recovery info
    maxTokensRecoveryCount: number
    // Memory recalls
    memoryRecalls: MemoryRecallEventData[]
    // Final result
    result: string | null
    error: string | null
    artifactId: string | null
}

export const initialStreamState: AgentStreamState = {
    status: 'idle',
    steps: [],
    messages: [],
    toolUses: new Map(),
    toolResults: new Map(),
    textDelta: '',
    thinkingDelta: '',
    agents: [],
    compactEvents: [],
    toolUseSummaries: [],
    maxTokensRecoveryCount: 0,
    memoryRecalls: [],
    result: null,
    error: null,
    artifactId: null,
}
