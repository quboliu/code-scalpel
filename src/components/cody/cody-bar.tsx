'use client'

/**
 * Cody —— bar 形态：居中横条输入条（从 Cody.tsx 拆出，行为不变）。
 */

import { type PointerEvent as ReactPointerEvent } from 'react'
import { motion } from 'motion/react'
import { Check, ChevronUp, Copy, Plus } from 'lucide-react'
import { useCodyStore } from '@/stores/useCodyStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { useI18n } from '@/lib/i18n'
import { CodyParrot, type CodyState } from './CodyParrot'
import { Composer, type ComposerCommand, type ComposerReference, type ComposerRegistry } from '@/components/composer'

interface CodyBarProps {
    codyState: CodyState
    startDrag: (e: ReactPointerEvent) => void
    onParrotDoubleTap: () => void
    startNewConversation: () => void
    codyRegistry: ComposerRegistry
    composerDraft: string
    composerRefs: ComposerReference[]
    composerCommand: ComposerCommand | null
    setComposerDraft: (next: string) => void
    setComposerRefs: (next: ComposerReference[]) => void
    setComposerCommand: (next: ComposerCommand | null) => void
    sendFromComposer: () => void
    copiedId: string | null
    copyConversation: () => void
    hasConversationToCopy: boolean
    isNarrow: boolean
    onBarResizePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
}

export function CodyBar({
    codyState,
    startDrag,
    onParrotDoubleTap,
    startNewConversation,
    codyRegistry,
    composerDraft,
    composerRefs,
    composerCommand,
    setComposerDraft,
    setComposerRefs,
    setComposerCommand,
    sendFromComposer,
    copiedId,
    copyConversation,
    hasConversationToCopy,
    isNarrow,
    onBarResizePointerDown,
}: CodyBarProps) {
    const authed = useAuthStore((s) => s.isAuthenticated)
    const stream = useCodyStore((s) => s.stream)
    const expand = useCodyStore((s) => s.expand)
    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'
    const { t } = useI18n()
    // 本组件仅在 `isBar && !flying` 分支渲染（见 Cody.tsx），flying 恒为 false。
    const flying = false as const

    return (
        <div className="flex h-full cursor-grab items-center gap-3 px-4 active:cursor-grabbing" onPointerDown={startDrag}>
            {/* 双击鹦鹉直接进全屏。用 button（startDrag 排除 button，不当拖拽起点）+
                两次点击计时检测，比依赖原生 dblclick 与 framer-motion 拖拽共存更稳。 */}
            <button
                type="button"
                onClick={onParrotDoubleTap}
                title={t('cody.dblClickFullscreen')}
                className="flex shrink-0 cursor-pointer select-none items-center"
            >
                <motion.div
                    animate={flying ? { rotate: -14, scale: 1.08 } : { rotate: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                >
                    <CodyParrot size={28} state={codyState} />
                </motion.div>
            </button>
            <button
                type="button"
                onClick={startNewConversation}
                title={t('cody.newConversation')}
                aria-label={t('cody.newConversation')}
                className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
                <Plus className="h-4 w-4" />
            </button>
            <Composer
                registry={codyRegistry}
                value={composerDraft}
                references={composerRefs}
                command={composerCommand}
                onChange={setComposerDraft}
                onReferencesChange={setComposerRefs}
                onCommandChange={setComposerCommand}
                onSubmit={sendFromComposer}
                placeholder={authed ? t('cody.barPlaceholderAuthed') : t('cody.barPlaceholderGuest')}
                disabled={isStreaming}
                variant="compact"
                autoFocus
                className="flex-1"
            />
            <button
                type="button"
                onClick={copyConversation}
                disabled={!hasConversationToCopy}
                title={copiedId === 'conversation' ? t('cody.conversationCopied') : t('cody.copyConversation')}
                aria-label={t('cody.copyConversation')}
                className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
                {copiedId === 'conversation' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
                type="button"
                onClick={expand}
                title={t('cody.expandCody')}
                className="rounded-md px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label={t('cody.expandCody')}
            >
                <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <kbd className="rounded bg-foreground/10 px-1.5 py-0.5 text-[10px] text-muted-foreground">Ctrl+`</kbd>
            {!isNarrow && (
                <div
                    role="presentation"
                    onPointerDown={onBarResizePointerDown}
                    className="flex h-full cursor-ew-resize items-center justify-end px-1 text-muted-foreground/60"
                    title={t('cody.resizeWidth')}
                >
                    <span className="h-4 w-px bg-border/70" />
                    <span className="h-4 w-px -ml-px bg-border/50" />
                </div>
            )}
        </div>
    )
}
