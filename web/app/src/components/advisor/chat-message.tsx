'use client'

import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Bot, User } from 'lucide-react'
import type { AdvisorMessage } from '@/lib/api'

interface ChatMessageProps {
    message: AdvisorMessage
}

export const ChatMessage = memo(function ChatMessage({ message }: ChatMessageProps) {
    const isUser = message.role === 'user'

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
                    <div className="prose prose-sm max-w-none dark:prose-invert [&_p]:mb-2 [&_p]:last:mb-0 [&_pre]:bg-background/50 [&_pre]:rounded-lg [&_code]:text-xs">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {message.content || '_Thinking..._'}
                        </ReactMarkdown>
                    </div>
                )}
            </div>
        </div>
    )
})
