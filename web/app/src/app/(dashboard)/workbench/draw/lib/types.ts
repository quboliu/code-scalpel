// Local types for the chat surface. Kept narrow on purpose: the canonical
// engine + diagram model lives in lib/engines; this file only describes what
// the chat UI itself manipulates (messages, attachments, mention chips, agent
// events).

import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import type { ComposerCommand, ComposerReference } from '@/components/composer'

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
    /** Task 202605240059：服务端校验失败时挂在 assistant message 上的修复元数据。
     *  - generationFailed：标记本条生成被服务端 ValidateSource 拒绝
     *  - lastError：从结构化 error event 提取的修复 hint，供「重新生成」按钮拼到下一次 user prompt */
    meta?: {
        generationFailed?: boolean
        lastError?: {
            code?: string
            reason?: string
            hint?: string
            snippet?: string
        }
    }
    createdAt: number
}

/** One step in the agent's reasoning trace, surfaced by AgentInspector. */
export type AgentEvent =
    | { type: 'thought'; text: string; at: number }
    | { type: 'tool_use'; id: string; name: string; args: unknown; at: number }
    | { type: 'tool_result'; id: string; summary: string; at: number }
    | { type: 'source_delta'; chunk: string; at: number }
    /** Task 202605240059：error event 现在带结构化字段（向后兼容 message） */
    | {
          type: 'error'
          message: string
          code?: string
          hint?: string
          snippet?: string
          at: number
      }

/** Submit payload assembled by AIChat + handed to useDrawAgentChat.send(). */
export type SubmitPayload = {
    text: string
    engine: RegisteredEngineId
    source: string
    attachments?: Attachment[]
    /**
     * 可选：@图范式 选中后由 AIChat 传入的图范式版本 ID（ADR 0014 §三，Slice 3）。
     * 后端 drawchat.Run() 按引擎一致性决定是否注入 BodyMarkdown（防漂移）。
     */
    paradigmVersionId?: string
    /**
     * 可选：当前编辑的 DiagramSet ID，供后端自动读取绑定的图范式。
     * paradigmVersionId 非空时优先。
     */
    diagramSetId?: string
    /**
     * ADR 0015：结构化 `@` 引用列表（取代裸 token `@kind:value`）。
     * 后端按 kind 分类水合（codeset 句柄、图集/范式 inline）。
     */
    references?: ComposerReference[]
    /**
     * ADR 0015：本轮 arm 的 `/` 命令（skill-backed 领域命令或内置转控）。
     */
    command?: ComposerCommand
}
