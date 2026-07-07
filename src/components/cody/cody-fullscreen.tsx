'use client'

/**
 * Cody —— fullscreen 形态：侧栏（历史 + workspace 预留 + glass 调节）+ 主会话区
 * （从 Cody.tsx 拆出，行为不变）。本组件仅在 `isFull && !flying` 分支渲染。
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Check, Copy, Minimize2, Plus } from 'lucide-react'
import { useCodyStore } from '@/stores/useCodyStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { useI18n } from '@/lib/i18n'
import { CodyParrot, type CodyState } from './CodyParrot'
import { CodyConversationList } from './cody-conversation-list'
import { MessageReferenceChips } from './message-metadata'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { StreamingMessage } from './streaming-message'
import { Composer, type ComposerCommand, type ComposerReference, type ComposerRegistry } from '@/components/composer'

interface CodyFullscreenProps {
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
}

export function CodyFullscreen({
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
}: CodyFullscreenProps) {
    const authed = useAuthStore((s) => s.isAuthenticated)
    const messages = useCodyStore((s) => s.messages)
    const stream = useCodyStore((s) => s.stream)
    const retryLastMessage = useCodyStore((s) => s.retryLastMessage)
    const glassOpacity = useCodyStore((s) => s.glassOpacity)
    const setGlassOpacity = useCodyStore((s) => s.setGlassOpacity)
    const collapse = useCodyStore((s) => s.collapse)
    const toggleFullscreen = useCodyStore((s) => s.toggleFullscreen)
    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'
    const { t } = useI18n()
    const [isFullSidebarOpen, setIsFullSidebarOpen] = useState(true)
    const endRef = useRef<HTMLDivElement>(null)
    // 本组件仅在 `isFull` 分支渲染（见 Cody.tsx），此处 isFull 恒为 true。
    const isFull = true as const

    const shellBackground = `hsl(var(--background) / ${glassOpacity})`
    const sectionBackground = `hsl(var(--background) / ${Math.max(glassOpacity - 0.08, 0.34)})`

    // 自动滚到底
    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, stream.textDelta])

    return (
        <>
            {shouldRenderHistory && (
                <aside
                    style={{ backgroundColor: shellBackground }}
                    className={`hidden h-full min-h-0 overflow-hidden border-r border-border/40 lg:flex ${
                        isFullSidebarOpen ? 'w-[260px]' : 'w-14'
                    } flex-col`}
                >
                    <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
                        <div className={`flex items-center gap-2 ${isFullSidebarOpen ? '' : 'justify-center w-full'}`}>
                            <CodyParrot size={18} state={codyState} />
                            <span className={isFullSidebarOpen ? 'text-sm font-medium' : 'sr-only'}>{t('cody.title')}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsFullSidebarOpen((value) => !value)}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
                            aria-label={isFullSidebarOpen ? t('cody.collapse') : t('cody.expandCody')}
                            title={isFullSidebarOpen ? t('cody.collapse') : t('cody.expandCody')}
                        >
                            {isFullSidebarOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                    </div>

                    {isFullSidebarOpen && (
                        <>
                            <button
                                type="button"
                                onClick={startNewConversation}
                                title={t('cody.newConversation')}
                                aria-label={t('cody.newConversation')}
                                className="m-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-border/40 bg-background/80 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-background/90"
                            >
                                <Plus className="h-4 w-4" />
                                <span>{t('cody.newChat')}</span>
                            </button>

                            <div className="border-t border-border/40 p-3">
                                <p className="mb-1 text-xs font-medium text-muted-foreground">{t('cody.workspace')}</p>
                                {/* 预留功能区：后续接入 Cody 专属项目功能入口 */}
                                <div className="rounded-md border border-dashed border-border/50 px-3 py-2 text-xs text-muted-foreground">
                                    {t('cody.comingSoon')}
                                </div>
                            </div>

                            <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
                                <span className="text-sm font-medium">{t('cody.recents')}</span>
                            </div>
                            <CodyConversationList />
                        </>
                    )}

                    <div className="border-t border-border/40 px-3 py-3">
                        <label className="block">
                            <span className="mb-1 block text-xs text-muted-foreground">Glass</span>
                            <input
                                type="range"
                                min={0.4}
                                max={1}
                                step={0.05}
                                value={glassOpacity}
                                onChange={(event) =>
                                    setGlassOpacity(Number(event.target.value))
                                }
                                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted/40"
                                aria-label="Glass opacity"
                            />
                            <div className="mt-1 text-xs text-muted-foreground">
                                {Math.round(glassOpacity * 100)}%
                            </div>
                        </label>
                    </div>
                </aside>
            )}

            <section className="relative flex min-h-0 min-w-0 flex-1 flex-col" style={{ backgroundColor: sectionBackground }}>
                {/* 全屏主区 header 不再重复 Cody 品牌（侧栏已有），只留右侧控件 */}
                <div className={`flex items-center gap-2 border-b border-border/40 px-3 py-2 ${isFull ? '' : 'cursor-grab active:cursor-grabbing'}`} onPointerDown={startDrag}>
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
                            <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
                    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col space-y-4">
                        {messages.length === 0 && stream.status === 'idle' && (
                            <div className="flex flex-1 items-center justify-center py-12 text-center">
                                <p className="max-w-md text-sm text-muted-foreground">{authed ? t('cody.emptyAuthed') : t('cody.emptyGuest')}</p>
                            </div>
                        )}
                        {messages.map((m) =>
                            m.role === 'user' ? (
                                <div key={m.id} className="flex justify-end">
                                    <div className="max-w-[76%]">
                                        <MessageReferenceChips metadata={m.metadata} />
                                        <div className="rounded-2xl bg-muted/60 px-3 py-2 text-sm text-foreground">{m.content}</div>
                                    </div>
                                </div>
                            ) : (
                                <div key={m.id} className="w-full space-y-2">
                                    {m.content ? <MarkdownView markdown={m.content} compact /> : <p className="text-sm text-muted-foreground">{t('cody.noReply')}</p>}
                                    <div className="flex justify-start">
                                        <button
                                            type="button"
                                            onClick={() => copyMessage(m.content, m.id)}
                                            className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-background/80 px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-background"
                                        >
                                            {copiedId === m.id ? (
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
                                </div>
                            )
                        )}
                        <StreamingMessage stream={stream} onRetry={retryLastMessage} />
                        <div ref={endRef} />
                    </div>
                </div>

                <div className="border-t border-border/40 p-4">
                    <div className="mx-auto w-full max-w-3xl space-y-2">
                        <Composer
                            registry={codyRegistry}
                            value={composerDraft}
                            references={composerRefs}
                            command={composerCommand}
                            onChange={setComposerDraft}
                            onReferencesChange={setComposerRefs}
                            onCommandChange={setComposerCommand}
                            onSubmit={sendFromComposer}
                            placeholder={t('cody.askAnything')}
                            disabled={isStreaming}
                        />
                        <p className="px-2 text-center text-xs text-muted-foreground">{t('cody.disclaimer')}</p>
                    </div>
                </div>
            </section>
        </>
    )
}
