// Local types for the V3 chat surface. Kept narrow on purpose: the canonical
// engine + diagram model lives in _v2/lib; this file only describes what the
// chat UI itself manipulates (messages, attachments, mention chips, agent
// events). P6 will overlap with these when wiring the V3 SSE protocol.

import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v2/lib/engines/registry'

/** A single mention recognised in the input text, after parser pass. */
export type Mention = {
    kind: 'project' | 'symbol' | 'file' | 'diagram'
    value: string
    /** The original `@kind:value` token as it appears in the message. */
    raw: string
}

/** Candidate shown in the @ popover, returned by useMentionCandidates. */
export type MentionCandidate = {
    kind: Mention['kind']
    value: string
    /** Human-readable label rendered in the popover row. */
    label: string
    /** Optional second-line subtitle, e.g. file path / package. */
    sub?: string
}

/** Inline attachment for multimodal future. P4-α only handles text. */
export type Attachment =
    | { kind: 'text'; content: string }
    | { kind: 'file'; name: string; size: number; mime: string; dataB64: string }
    | { kind: 'image'; name: string; mime: string; dataB64: string }

/** One message in the chat thread. */
export type ChatMessage = {
    id: string
    role: 'user' | 'assistant' | 'system'
    /** Plain text body. For user messages includes raw @ tokens (no chip rendering yet in α). */
    content: string
    /** Optional attached items (P4-β / γ). */
    attachments?: Attachment[]
    /** Optional events emitted by the agent (tool_use / tool_result / thought).
     *  Empty for user messages. Populated by the SSE consumer in P6. */
    events?: AgentEvent[]
    createdAt: number
}

/** One step in the agent's reasoning trace, surfaced by AgentInspector. */
export type AgentEvent =
    | { type: 'thought'; text: string; at: number }
    | { type: 'tool_use'; id: string; name: string; args: unknown; at: number }
    | { type: 'tool_result'; id: string; summary: string; at: number }
    | { type: 'source_delta'; chunk: string; at: number }
    | { type: 'error'; message: string; at: number }

/** Submit payload assembled by AIChatV3 + handed to useDrawAgentChat.send(). */
export type SubmitPayload = {
    text: string
    engine: RegisteredEngineId
    source: string
    attachments?: Attachment[]
}
