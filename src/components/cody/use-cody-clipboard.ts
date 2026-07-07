'use client'

/**
 * Cody 复制到剪贴板（单条消息 / 整段会话文字稿）——从 Cody.tsx 拆出。
 */

import { useState } from 'react'
import { useCodyStore } from '@/stores/useCodyStore'
import type { CodyMessage } from '@/lib/api'
import { formatReferenceList } from './message-metadata'

function formatConversationTranscript(messages: CodyMessage[], streamingText?: string) {
    const rows = messages
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim())
        .map((m) => {
            const role = m.role === 'user' ? 'User' : 'Cody'
            const refs = formatReferenceList(m.metadata)
            const refLine = refs ? `\n@ ${refs}` : ''
            return `${role}:${refLine}\n${m.content.trim()}`
        })
    const pending = streamingText?.trim()
    if (pending) rows.push(`Cody:\n${pending}`)
    return rows.join('\n\n')
}

export function useCodyClipboard() {
    const messages = useCodyStore((s) => s.messages)
    const streamTextDelta = useCodyStore((s) => s.stream.textDelta)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    const copyText = async (text: string, id?: string) => {
        if (!text) return
        let ok = false
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text)
                ok = true
            }
        } catch {
            ok = false
        }
        if (!ok) {
            // 不安全上下文（http 非 localhost）下 navigator.clipboard 为 undefined，用 execCommand 兜底
            try {
                const ta = document.createElement('textarea')
                ta.value = text
                ta.style.position = 'fixed'
                ta.style.top = '-9999px'
                ta.setAttribute('readonly', '')
                document.body.appendChild(ta)
                ta.select()
                ok = document.execCommand('copy')
                document.body.removeChild(ta)
            } catch {
                ok = false
            }
        }
        if (ok && id) {
            setCopiedId(id)
            setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500)
        }
    }

    const copyMessage = (text: string, id?: string) => copyText(text, id)
    const conversationTranscript = formatConversationTranscript(messages, streamTextDelta)
    const hasConversationToCopy = Boolean(conversationTranscript.trim())
    const copyConversation = () => copyText(conversationTranscript, 'conversation')

    return { copiedId, copyMessage, copyConversation, hasConversationToCopy }
}
