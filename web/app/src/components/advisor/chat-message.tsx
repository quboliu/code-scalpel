'use client'

import { memo } from 'react'
import { Bot, User } from 'lucide-react'
import type { AdvisorMessage } from '@/lib/api'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useI18n } from '@/lib/i18n'

interface ChatMessageProps {
    message: AdvisorMessage
}

export const ChatMessage = memo(function ChatMessage({ message }: ChatMessageProps) {
    const isUser = message.role === 'user'
    const { t } = useI18n()

    return (
        <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                isUser
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
            }`}>
                {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </div>
            <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                isUser
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60'
            }`}>
                {isUser ? (
                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                ) : (
                    message.content ? (
                        <MarkdownView markdown={message.content} compact />
                    ) : (
                        <p className="text-sm text-muted-foreground">{t('cody.noReply')}</p>
                    )
                )}
            </div>
        </div>
    )
})
