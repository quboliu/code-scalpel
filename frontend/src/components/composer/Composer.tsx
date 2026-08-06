'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { BrowseModal } from './BrowseModal'
import { CommandChip } from './CommandChip'
import { MentionPopover } from './MentionPopover'
import { ReferenceBrowserModal } from './ReferenceBrowserModal'
import { ReferenceTray } from './ReferenceTray'
import { removeComposerTriggerFragment } from './composerTriggers'
import { useCommandSelection } from './useCommandSelection'
import { useComposerKeyboardNavigation } from './useComposerKeyboardNavigation'
import { useComposerOverlayState } from './useComposerOverlayState'
import { useCandidates } from './useCandidates'
import { useCommands } from './useCommands'
import { useReferenceSelection } from './useReferenceSelection'
import type {
    ComposerCommand,
    ComposerReference,
    ComposerRegistry,
} from './types'

/**
 * Composer — the shared, registry-driven chat input (ADR 0015 §三).
 *
 * Generalised from draw's MentionInput. Owns:
 *  - a real <textarea> (CJK-IME robust — NO contenteditable, no inline chips)
 *  - `@` trigger → inline reference popover → confirmed refs land in the tray
 *  - `/` trigger → command popover → built-ins run on select; skill commands
 *    arm-the-turn via a mode chip (flavor B)
 *  - keyboard nav (↑↓ / Esc / Enter / Tab) + submit
 *
 * References / command are controlled by the parent (onReferencesChange /
 * onCommandChange) so the send path stays structured and the textarea never
 * embeds `@kind:value` tokens.
 */

type Props = {
    registry: ComposerRegistry
    value: string
    references: ComposerReference[]
    command: ComposerCommand | null
    onChange: (next: string) => void
    onReferencesChange: (next: ComposerReference[]) => void
    onCommandChange: (next: ComposerCommand | null) => void
    onSubmit: () => void
    placeholder?: string
    disabled?: boolean
    variant?: 'default' | 'compact'
    autoFocus?: boolean
    className?: string
}

export function Composer({
    registry,
    value,
    references,
    command,
    onChange,
    onReferencesChange,
    onCommandChange,
    onSubmit,
    placeholder,
    disabled,
    variant = 'default',
    autoFocus,
    className,
}: Props) {
    const { t } = useI18n()
    const textareaRef = useRef<HTMLTextAreaElement | null>(null)
    const [legacyBrowseOpen, setLegacyBrowseOpen] = useState(false)
    const {
        trigger,
        browseOpen,
        refreshTrigger,
        closeTrigger,
        openBrowseAll,
        closeBrowseAll,
    } = useComposerOverlayState()

    const engine = registry.skillCommandQuery?.engine
    const legacyReferenceKinds = useMemo(
        () => registry.referenceKinds.filter((config) => !config.section),
        [registry.referenceKinds],
    )

    // ── `@` reference candidates (inline popover) ───────────────────────────
    const { candidates, loading: candidatesLoading } = useCandidates(
        registry.referenceKinds,
        trigger?.type === '@' ? trigger.query : '',
        {
            engine,
            pageSize: 8,
            enabled: registry.referenceBrowser ? trigger?.type === '@' : true,
        },
    )

    const {
        commandRows,
        commandLabel,
        loading: commandsLoading,
    } = useCommands({
        registry,
        query: trigger?.type === '/' ? trigger.query : null,
        command,
        translate: t,
    })

    const handleChange = useCallback(
        (e: React.ChangeEvent<HTMLTextAreaElement>) => {
            const next = e.target.value
            onChange(next)
            const caret = e.target.selectionStart ?? next.length
            refreshTrigger(next, caret)
        },
        [onChange, refreshTrigger],
    )

    // Remove the trigger fragment (e.g. "@diag") from the text after a pick —
    // references / commands never live as inline tokens.
    const stripTriggerFragment = useCallback((restoreTextareaFocus = true) => {
        if (!trigger) return
        const el = textareaRef.current
        const caret = el?.selectionStart ?? value.length
        const next = removeComposerTriggerFragment(value, trigger, caret)
        onChange(next.value)
        if (!restoreTextareaFocus) return
        requestAnimationFrame(() => {
            if (!el) return
            el.focus()
            el.setSelectionRange(next.caret, next.caret)
        })
    }, [trigger, value, onChange])

    // BrowseAll 会关闭 trigger；在此先删除 `@...` 片段，且不把焦点
    // 抢回 textarea，让随后打开的 modal search 正常 autoFocus。
    const handleOpenBrowseAll = useCallback(() => {
        stripTriggerFragment(false)
        openBrowseAll()
    }, [openBrowseAll, stripTriggerFragment])

    const closeLegacyBrowse = useCallback(() => {
        setLegacyBrowseOpen(false)
        requestAnimationFrame(() => textareaRef.current?.focus())
    }, [])

    const closeParadigmBrowser = useCallback(() => {
        closeBrowseAll()
        requestAnimationFrame(() => textareaRef.current?.focus())
    }, [closeBrowseAll])

    const openLegacyBrowser = useCallback(() => {
        closeBrowseAll()
        setLegacyBrowseOpen(true)
    }, [closeBrowseAll])

    const afterReferenceConfirm = useCallback(() => {
        stripTriggerFragment()
        closeTrigger()
    }, [stripTriggerFragment, closeTrigger])

    const { confirmReference, selectReferenceCandidate, removeReference } = useReferenceSelection({
        references,
        candidates,
        onReferencesChange,
        onAfterConfirm: afterReferenceConfirm,
    })

    const afterCommandSelect = useCallback(() => {
        stripTriggerFragment()
        closeTrigger()
    }, [stripTriggerFragment, closeTrigger])

    const { selectCommandRow } = useCommandSelection({
        commandRows,
        commands: registry.commands,
        onCommandChange,
        onAfterSelect: afterCommandSelect,
    })

    const keyboardMode = trigger?.type ?? null
    const activeCount =
        keyboardMode === '@' ? candidates.length : keyboardMode === '/' ? commandRows.length : 0
    const { highlight, handleKeyDown } = useComposerKeyboardNavigation({
        mode: keyboardMode,
        activeCount,
        onClose: closeTrigger,
        onSelectReference: selectReferenceCandidate,
        onSelectCommand: selectCommandRow,
        onSubmit,
    })

    const isCompact = variant === 'compact'

    return (
        <div className={cn('relative min-w-0', className)}>
            {/* arm-the-turn 模式 chip + @ 引用托盘 */}
            {(commandLabel || references.length > 0) && (
                <div className={cn('flex flex-wrap items-center gap-1.5', isCompact ? 'mb-1' : 'mb-2')}>
                    {commandLabel ? (
                        <CommandChip name={commandLabel} onClear={() => onCommandChange(null)} />
                    ) : null}
                    <ReferenceTray
                        references={references}
                        referenceKinds={registry.referenceKinds}
                        onRemove={removeReference}
                    />
                </div>
            )}

            <textarea
                ref={textareaRef}
                value={value}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                disabled={disabled}
                rows={isCompact ? 1 : 3}
                autoFocus={autoFocus}
                className={cn(
                    'w-full resize-none text-sm placeholder:text-muted-foreground focus:outline-none disabled:opacity-50',
                    isCompact
                        ? 'h-9 min-h-9 overflow-hidden rounded-md border-0 bg-transparent px-2 py-2 leading-5'
                        : 'rounded-md border border-border bg-background px-3 py-2 focus:border-primary',
                )}
            />

            {trigger ? (
                trigger.type === '@' ? (
                    <MentionPopover
                        mode="reference"
                        referenceKinds={registry.referenceKinds}
                        candidates={candidates}
                        loading={candidatesLoading}
                        highlight={highlight}
                        onSelect={selectReferenceCandidate}
                        onBrowseAll={registry.referenceBrowser ? handleOpenBrowseAll : openBrowseAll}
                        browseAllLabel={t('composer.browseAll')}
                        otherReferencesLabel={t('composer.reference.otherGroup')}
                        emptyLabel={t('composer.reference.empty')}
                        loadingLabel={t('composer.loading')}
                    />
                ) : (
                    <MentionPopover
                        mode="command"
                        commands={commandRows}
                        loading={commandsLoading}
                        highlight={highlight}
                        onSelect={selectCommandRow}
                        emptyLabel={t('composer.command.empty')}
                        loadingLabel={t('composer.loading')}
                    />
                )
            ) : null}

            {registry.referenceBrowser ? (
                <>
                    <ReferenceBrowserModal
                        open={browseOpen}
                        onClose={closeParadigmBrowser}
                        browser={registry.referenceBrowser}
                        engine={engine}
                        onPick={confirmReference}
                        onBrowseOtherReferences={
                            legacyReferenceKinds.length > 0
                                ? openLegacyBrowser
                                : undefined
                        }
                    />
                    <BrowseModal
                        open={legacyBrowseOpen}
                        onClose={closeLegacyBrowse}
                        referenceKinds={legacyReferenceKinds}
                        lazy
                        engine={engine}
                        onPick={confirmReference}
                        title={t('composer.browse.title')}
                        searchPlaceholder={t('composer.browse.search')}
                        emptyLabel={t('composer.reference.empty')}
                        loadingLabel={t('composer.loading')}
                        previewEmptyLabel={t('composer.browse.previewEmpty')}
                        noPreviewLabel={t('composer.browse.noPreview')}
                        insertLabel={t('composer.browse.insert')}
                        wordsLabel={t('composer.browse.words')}
                    />
                </>
            ) : (
                <BrowseModal
                    open={browseOpen}
                    onClose={closeBrowseAll}
                    referenceKinds={registry.referenceKinds}
                    engine={engine}
                    onPick={confirmReference}
                    title={t('composer.browse.title')}
                    searchPlaceholder={t('composer.browse.search')}
                    emptyLabel={t('composer.reference.empty')}
                    loadingLabel={t('composer.loading')}
                    previewEmptyLabel={t('composer.browse.previewEmpty')}
                    noPreviewLabel={t('composer.browse.noPreview')}
                    insertLabel={t('composer.browse.insert')}
                    wordsLabel={t('composer.browse.words')}
                />
            )}
        </div>
    )
}
