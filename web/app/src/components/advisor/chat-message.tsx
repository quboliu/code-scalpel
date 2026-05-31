'use client'

import { memo } from 'react'
import type { AdvisorMessage } from '@/lib/api'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useI18n } from '@/lib/i18n'

interface ChatMessageProps {
    message: AdvisorMessage
}

// ChatGPT 式：无头像。用户消息右对齐淡气泡；助手消息全宽、无气泡纯文本。
export const ChatMessage = memo(function ChatMessage({ message }: ChatMessageProps) {
    const isUser = message.role === 'user'
    const { t } = useI18n()

    if (isUser) {
        return (
            <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 text-sm whitespace-pre-wrap text-foreground">
                    {message.content}
                </div>
            </div>
        )
    }

    return (
        <div className="w-full text-sm">
            {message.content ? (
                <MarkdownView markdown={message.content} compact />
            ) : (
                <p className="text-muted-foreground">{t('cody.noReply')}</p>
            )}
        </div>
    )
})
