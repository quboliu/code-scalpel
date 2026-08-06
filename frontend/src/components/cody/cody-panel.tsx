'use client'

/**
 * Cody —— panel 形态：消息列表 + Composer 输入区（+ 预留历史侧栏，当前恒不渲染——
 * shouldRenderHistory 在 panel 分支下恒为 false，见 Cody.tsx 的 isFull && authed
 * 定义；此处按原样保留分支结构，不做「死代码」判断式改写）。
 * 从 Cody.tsx 拆出，行为不变。本组件仅在 `isPanel && !flying` 分支渲染。
 */

import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { motion } from 'motion/react'
import { Check, Copy, Minimize2, Plus } from 'lucide-react'
import { useCodyStore } from '@/stores/useCodyStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { useI18n } from '@/lib/i18n'
import { CodyParrot, type CodyState } from './CodyParrot'
import { CodyConversationList } from './cody-conversation-list'
import { ChatMessage } from './chat-message'
import { StreamingMessage } from './streaming-message'
import { Composer, type ComposerCommand, type ComposerReference, type ComposerRegistry } from '@/components/composer'

interface CodyPanelProps {
    shouldRenderHistory: boolean
    codyState: CodyState
    startDrag: (e: ReactPointerEvent) => void
    startNewConversation: () => void
    doRecall: () => void
    codyRegistry: ComposerRegistry
    composerDraft: string
    composerRefs: ComposerReference[]
    composerCommand: ComposerCommand | null
    setComposerDraft: (next: string) => void
    setComposerRefs: (next: ComposerReference[]) => void
    setComposerCommand: (next: ComposerCommand | null) => void
    sendFromComposer: () => void
    copiedId: string | null
    copyMessage: (text: string, id?: string) => void
    copyConversation: () => void
    hasConversationToCopy: boolean
    isNarrow: boolean
    onPanelResizePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
}

export function CodyPanel({
    shouldRenderHistory,
    codyState,
    startDrag,
    startNewConversation,
    doRecall,
    codyRegistry,
    composerDraft,
    composerRefs,
    composerCommand,
    setComposerDraft,
    setComposerRefs,
    setComposerCommand,
    sendFromComposer,
    copiedId,
    copyMessage,
    copyConversation,
    hasConversationToCopy,
    isNarrow,
    onPanelResizePointerDown,
}: CodyPanelProps) {
    const authed = useAuthStore((s) => s.isAuthenticated)
    const messages = useCodyStore((s) => s.messages)
    const stream = useCodyStore((s) => s.stream)
    const retryLastMessage = useCodyStore((s) => s.retryLastMessage)
    const collapse = useCodyStore((s) => s.collapse)
    const toggleFullscreen = useCodyStore((s) => s.toggleFullscreen)
    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'
    const { t } = useI18n()
    const endRef = useRef<HTMLDivElement>(null)
    // 本组件仅在 `isPanel`（即 !isFull）分支渲染（见 Cody.tsx），此处 isFull/flying 恒为 false。
    const isFull = false as const
    const flying = false as const
    const isPanel = true as const

    // 自动滚到底
    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, stream.textDelta])

    return (
        <>
            {shouldRenderHistory && (
                <aside className="hidden w-64 flex-col border-r border-border/60 bg-muted/45 lg:flex">
                    <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
                        <span className="text-sm font-medium">{t('cody.history')}</span>
                        <button
                            type="button"
                            onClick={startNewConversation}
                            title={t('cody.newConversation')}
                            aria-label={t('cody.newConversation')}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                        >
                            <Plus className="h-4 w-4" />
                        </button>
                    </div>
                    <CodyConversationList />
                </aside>
            )}

            {/* flex flex-col 必须有：header(auto)/消息区(flex-1 可滚)/输入框(auto) 纵向堆叠；
                S2 重构插入此 section 时漏了 flex-col，导致消息区 flex-1 失效、滚不动、内容溢出（已修 bug）。 */}
            <section className="flex min-h-0 flex-1 flex-col">
                <div className={`flex items-center gap-2 border-b border-border/40 px-3 py-2 ${isFull ? '' : 'cursor-grab active:cursor-grabbing'}`} onPointerDown={startDrag}>
                    <motion.div animate={flying ? { rotate: -14, scale: 1.08 } : { rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
                        <CodyParrot size={26} state={codyState} />
                    </motion.div>
                    <span className="text-sm font-medium">{t('cody.title')}</span>
                    <div className="ml-auto flex items-center gap-1">
                        <button
                            onClick={startNewConversation}
                            title={t('cody.newConversation')}
                            aria-label={t('cody.newConversation')}
                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                            onClick={copyConversation}
                            disabled={!hasConversationToCopy}
                            title={copiedId === 'conversation' ? t('cody.conversationCopied') : t('cody.copyConversation')}
                            aria-label={t('cody.copyConversation')}
                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {copiedId === 'conversation' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                        <button
                            onClick={collapse}
                            title={t('cody.collapse')}
                            aria-label={t('cody.collapse')}
                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <Minimize2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                            onClick={toggleFullscreen}
                            title={isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                            aria-label={isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            {isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                        </button>
                        <button
                            onClick={doRecall}
                            title={t('cody.recall')}
                            aria-label={t('cody.recall')}
                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            ✕
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4 min-h-0">
                    <div className={`space-y-4 ${isFull ? 'w-full' : 'mx-auto max-w-3xl'}`}>
                        {messages.length === 0 && stream.status === 'idle' && (
                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                <p className="text-sm text-muted-foreground">
                                    {authed
                                        ? t('cody.emptyAuthed')
                                        : t('cody.emptyGuest')
                                    }
                                </p>
                            </div>
                        )}
                        {messages.map((m) => (
                            <ChatMessage
                                key={m.id}
                                message={m}
                                onCopy={copyMessage}
                                copied={copiedId === m.id}
                            />
                        ))}
                        <StreamingMessage stream={stream} onRetry={retryLastMessage} />
                        <div ref={endRef} />
                    </div>
                </div>

                <div className="border-t border-border/40 p-3">
                    <div className={isFull ? '' : 'mx-auto max-w-3xl'}>
                        <Composer
                            registry={codyRegistry}
                            value={composerDraft}
                            references={composerRefs}
                            command={composerCommand}
                            onChange={setComposerDraft}
                            onReferencesChange={setComposerRefs}
                            onCommandChange={setComposerCommand}
                            onSubmit={sendFromComposer}
                            placeholder={t('cody.chatInputPlaceholder')}
                            disabled={isStreaming}
                        />
                    </div>
                </div>

                {isPanel && !isNarrow && (
                    <div
                        role="presentation"
                        onPointerDown={onPanelResizePointerDown}
                        title="拖拽调整宽高"
                        className="absolute right-2 bottom-2 z-10 h-4 w-4 cursor-nwse-resize touch-none"
                    >
                        <span className="absolute inset-0 border-r-2 border-b-2 border-muted-foreground/50" />
                    </div>
                )}
            </section>
        </>
    )
}
