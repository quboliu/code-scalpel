'use client'

import { useEffect, useRef } from 'react'
import { Bot, Plus, Sparkles, Trash2, MessageSquare } from 'lucide-react'
import { useAdvisorStore } from '@/stores/useAdvisorStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { ChatMessage } from '@/components/advisor/chat-message'
import { ChatInput } from '@/components/advisor/chat-input'
import { StreamingMessage } from '@/components/advisor/streaming-message'

const SUGGESTIONS = [
    { label: '分析项目架构', prompt: '帮我分析一下项目的整体架构' },
    { label: '查看我的项目', prompt: '列出我所有的项目' },
    { label: '代码质量检查', prompt: '帮我检查项目的代码质量' },
    { label: '最近的分析', prompt: '我最近做了哪些分析？' },
]

export default function AdvisorPage() {
    const {
        messages,
        stream,
        conversationId,
        conversations,
        sendMessage,
        loadConversations,
        loadConversation,
        newConversation,
        deleteConversation,
        cancelSession,
        setMode,
    } = useAdvisorStore()

    const { user } = useAuthStore()
    const messagesEndRef = useRef<HTMLDivElement>(null)
    const hasMessages = messages.length > 0 || stream.status !== 'idle'

    useEffect(() => {
        setMode('fullscreen')
        loadConversations()
    }, [setMode, loadConversations])

    // Auto-scroll on new messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, stream.textDelta])

    // Load conversation on mount if one is saved
    useEffect(() => {
        if (conversationId && messages.length === 0) {
            loadConversation(conversationId)
        }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'

    if (!hasMessages) {
        return (
            <div className="flex h-full flex-col">
                {/* Sidebar: conversation history */}
                <div className="flex flex-1">
                    {/* Left sidebar */}
                    {conversations.length > 0 && (
                        <div className="hidden w-64 shrink-0 border-r border-border/40 p-4 lg:block overflow-y-auto">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">历史对话</h3>
                                <button
                                    onClick={newConversation}
                                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                >
                                    <Plus className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="space-y-1">
                                {conversations.map((conv) => (
                                    <div
                                        key={conv.id}
                                        className={`group flex items-center gap-2 rounded-lg px-3 py-2 text-sm cursor-pointer transition-colors ${
                                            conversationId === conv.id
                                                ? 'bg-muted text-foreground'
                                                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                                        }`}
                                        onClick={() => loadConversation(conv.id)}
                                    >
                                        <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate flex-1">{conv.title || '新对话'}</span>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                deleteConversation(conv.id)
                                            }}
                                            className="hidden group-hover:block text-muted-foreground hover:text-destructive"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Welcome screen */}
                    <div className="flex flex-1 flex-col items-center justify-center px-6">
                        <div className="w-full max-w-2xl space-y-8">
                            {/* Avatar + greeting */}
                            <div className="text-center space-y-3">
                                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-500/20">
                                    <Sparkles className="h-8 w-8 text-white" />
                                </div>
                                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                                    {user?.display_name ? `你好，${user.display_name}` : '你好'}
                                </h1>
                                <p className="text-muted-foreground">
                                    我是 Code Scalpel 助手，可以帮你分析代码、查询图谱、管理项目
                                </p>
                            </div>

                            {/* Input */}
                            <ChatInput
                                onSend={sendMessage}
                                isStreaming={false}
                                placeholder="问我任何关于你的项目和代码的问题..."
                                autoFocus
                            />

                            {/* Suggestions */}
                            <div className="flex flex-wrap justify-center gap-2">
                                {SUGGESTIONS.map((s) => (
                                    <button
                                        key={s.label}
                                        onClick={() => sendMessage(s.prompt)}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background px-4 py-2 text-sm text-muted-foreground transition-all hover:bg-muted hover:text-foreground hover:border-border"
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    // Chat mode (has messages)
    return (
        <div className="flex h-full flex-col">
            <div className="flex flex-1 min-h-0">
                {/* Left sidebar */}
                {conversations.length > 0 && (
                    <div className="hidden w-64 shrink-0 border-r border-border/40 p-4 lg:block overflow-y-auto">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">历史对话</h3>
                            <button
                                onClick={newConversation}
                                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                            >
                                <Plus className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="space-y-1">
                            {conversations.map((conv) => (
                                <div
                                    key={conv.id}
                                    className={`group flex items-center gap-2 rounded-lg px-3 py-2 text-sm cursor-pointer transition-colors ${
                                        conversationId === conv.id
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                                    }`}
                                    onClick={() => loadConversation(conv.id)}
                                >
                                    <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate flex-1">{conv.title || '新对话'}</span>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            deleteConversation(conv.id)
                                        }}
                                        className="hidden group-hover:block text-muted-foreground hover:text-destructive"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Chat area */}
                <div className="flex flex-1 flex-col min-h-0">
                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto px-4 py-6">
                        <div className="mx-auto max-w-3xl space-y-6">
                            {messages.map((msg) => (
                                <ChatMessage key={msg.id} message={msg} />
                            ))}
                            <StreamingMessage stream={stream} />
                            <div ref={messagesEndRef} />
                        </div>
                    </div>

                    {/* Input */}
                    <div className="border-t border-border/30 bg-background/80 backdrop-blur-sm px-4 py-4">
                        <div className="mx-auto max-w-3xl">
                            <ChatInput
                                onSend={sendMessage}
                                onCancel={cancelSession}
                                isStreaming={isStreaming}
                                autoFocus
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
