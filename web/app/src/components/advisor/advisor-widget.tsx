'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Maximize2, X } from 'lucide-react'
import { useAdvisorStore } from '@/stores/useAdvisorStore'
import { ChatMessage } from './chat-message'
import { ChatInput } from './chat-input'
import { StreamingMessage } from './streaming-message'

export function AdvisorWidget() {
    const router = useRouter()
    const {
        widgetOpen,
        setWidgetOpen,
        mode,
        messages,
        stream,
        sendMessage,
        cancelSession,
        setMode,
        conversationId,
        loadConversation,
    } = useAdvisorStore()

    const messagesEndRef = useRef<HTMLDivElement>(null)
    const widgetRef = useRef<HTMLDivElement>(null)

    // Don't render on fullscreen page
    if (mode === 'fullscreen' || !widgetOpen) return null

    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'

    const goFullscreen = () => {
        setWidgetOpen(false)
        setMode('fullscreen')
        router.push('/assistant')
    }

    return (
        <div
            ref={widgetRef}
            className="fixed top-14 left-4 z-50 flex w-[400px] flex-col rounded-2xl border border-border/60 bg-background shadow-xl shadow-black/10"
            style={{ height: 'min(600px, 70vh)' }}
        >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
                <h3 className="text-sm font-medium text-foreground">AI 助手</h3>
                <div className="flex items-center gap-1">
                    <button
                        onClick={goFullscreen}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                        title="全屏"
                    >
                        <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                        onClick={() => setWidgetOpen(false)}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 min-h-0">
                <div className="space-y-4">
                    {messages.length === 0 && stream.status === 'idle' && (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <p className="text-sm text-muted-foreground">有什么我可以帮你的？</p>
                        </div>
                    )}
                    {messages.map((msg) => (
                        <ChatMessage key={msg.id} message={msg} />
                    ))}
                    <StreamingMessage stream={stream} />
                    <div ref={messagesEndRef} />
                </div>
            </div>

            {/* Input */}
            <div className="border-t border-border/40 p-3">
                <ChatInput
                    onSend={sendMessage}
                    onCancel={cancelSession}
                    isStreaming={isStreaming}
                    placeholder="输入消息..."
                    autoFocus
                />
            </div>
        </div>
    )
}
