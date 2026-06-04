'use client'

import { memo } from 'react'
import { Check, Copy } from 'lucide-react'
import type { AdvisorMessage } from '@/lib/api'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useI18n } from '@/lib/i18n'
import { MessageReferenceChips } from './message-metadata'

interface ChatMessageProps {
    message: AdvisorMessage
    onCopy?: (text: string, id?: string) => void
    copied?: boolean
}

// ChatGPT 式：无头像。用户消息右对齐淡气泡；助手消息全宽、无气泡纯文本。
export const ChatMessage = memo(function ChatMessage({ message, onCopy, copied }: ChatMessageProps) {
    const isUser = message.role === 'user'
    const { t } = useI18n()

    if (isUser) {
        return (
            <div className="flex justify-end">
                <div className="max-w-[85%]">
                    <MessageReferenceChips metadata={message.metadata} />
                    <div className="rounded-2xl bg-muted px-4 py-2.5 text-sm whitespace-pre-wrap text-foreground">
                        {message.content}
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full space-y-2 text-sm">
            {message.content ? (
                <MarkdownView markdown={message.content} compact />
            ) : (
                <p className="text-muted-foreground">{t('cody.noReply')}</p>
            )}
            {onCopy && message.content ? (
                <div className="flex justify-start">
                    <button
                        type="button"
                        onClick={() => onCopy(message.content, message.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-background/80 px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-background"
                    >
                        {copied ? (
                            <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                {t('cody.copied')}
                            </>
                        ) : (
                            <>
                                <Copy className="h-3.5 w-3.5" />
                                {t('cody.copy')}
                            </>
                        )}
                    </button>
                </div>
            ) : null}
        </div>
    )
})
