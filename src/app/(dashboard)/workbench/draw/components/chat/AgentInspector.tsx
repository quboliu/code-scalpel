'use client'

import { useState } from 'react'
import {
    AlertCircle,
    ChevronDown,
    ChevronRight,
    Cog,
    FileText,
    MessageSquareDashed,
    Sparkles,
} from 'lucide-react'
import type { AgentEvent, ChatMessage } from '../../lib/types'

type Props = {
    messages: ChatMessage[]
}

/**
 * AgentInspector renders the agent reasoning trace (thoughts / tool_use /
 * tool_result / source_delta / error) for the most recent assistant message.
 *
 * In P4-α the chat still flows through the V2 endpoint, which doesn't emit
 * any of these events — so the inspector renders an empty state explaining
 * that P6 will populate it. The component is shipped now so the right rail's
 * shape is locked and we don't rewrite layout in P6.
 */
export function AgentInspector({ messages }: Props) {
    const [open, setOpen] = useState(false)

    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')
    const events = lastAssistant?.events ?? []
    const errorCount = events.filter((e) => e.type === 'error').length

    return (
        <div className="border-t border-border bg-muted/30">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted-foreground hover:bg-muted"
            >
                {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <span>Agent 时间线</span>
                <span className="text-[10px] normal-case tracking-normal text-muted-foreground/70">
                    （P6 接通 SSE 后填充）
                </span>
                {events.length > 0 ? (
                    <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] normal-case">
                        {events.length} 事件
                        {errorCount > 0 ? ` · ${errorCount} 错` : ''}
                    </span>
                ) : null}
            </button>
            {open ? (
                <div className="max-h-48 overflow-auto px-3 py-2 text-xs">
                    {events.length === 0 ? (
                        <div className="text-muted-foreground">
                            当前 chat 仍走 V2 endpoint，未上报 agent 事件。P6 接通 DrawAgent SSE 后，这里会显示思考 / 工具调用 / 工具结果时间线。
                        </div>
                    ) : (
                        <ul className="space-y-1.5">
                            {events.map((ev, i) => (
                                <li key={i} className="flex gap-2">
                                    <EventIcon type={ev.type} />
                                    <div className="min-w-0 flex-1">
                                        <EventBody event={ev} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : null}
        </div>
    )
}

function EventIcon({ type }: { type: AgentEvent['type'] }) {
    const cls = 'h-3 w-3 mt-0.5 flex-shrink-0'
    switch (type) {
        case 'thought':
            return <MessageSquareDashed className={`${cls} text-muted-foreground`} />
        case 'tool_use':
            return <Cog className={`${cls} text-blue-500`} />
        case 'tool_result':
            return <FileText className={`${cls} text-emerald-500`} />
        case 'source_delta':
            return <Sparkles className={`${cls} text-neutral-500`} />
        case 'error':
            return <AlertCircle className={`${cls} text-red-500`} />
    }
}

function EventBody({ event }: { event: AgentEvent }) {
    switch (event.type) {
        case 'thought':
            return <div className="text-muted-foreground italic">{event.text}</div>
        case 'tool_use':
            return (
                <div>
                    <span className="font-mono text-foreground">{event.name}</span>
                    <span className="ml-2 text-muted-foreground">
                        {summariseArgs(event.args)}
                    </span>
                </div>
            )
        case 'tool_result':
            return (
                <div>
                    <span className="text-emerald-500">↳</span>{' '}
                    <span className="text-foreground">{event.summary}</span>
                </div>
            )
        case 'source_delta':
            return (
                <div className="truncate font-mono text-neutral-500">
                    {event.chunk.slice(0, 80)}
                    {event.chunk.length > 80 ? '…' : ''}
                </div>
            )
        case 'error':
            return <div className="text-red-500">{event.message}</div>
    }
}

function summariseArgs(args: unknown): string {
    if (args == null) return ''
    try {
        const s = JSON.stringify(args)
        return s.length > 120 ? s.slice(0, 120) + '…' : s
    } catch {
        return String(args)
    }
}
