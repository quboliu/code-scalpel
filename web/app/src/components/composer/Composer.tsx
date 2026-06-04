'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '@/lib/i18n'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BrowseModal } from './BrowseModal'
import { buildCommandRows, type CommandRow } from './commandGroups'
import { CommandChip } from './CommandChip'
import { MentionPopover } from './MentionPopover'
import { ReferenceTray } from './ReferenceTray'
import { useCandidates } from './useCandidates'
import type {
    CommandConfig,
    ComposerCommand,
    ComposerReference,
    ComposerRegistry,
    SkillCommand,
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

type Trigger =
    | { type: '@'; start: number; query: string }
    | { type: '/'; start: number; query: string }
    | null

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
    const [trigger, setTrigger] = useState<Trigger>(null)
    const [highlight, setHighlight] = useState(0)
    const [browseOpen, setBrowseOpen] = useState(false)
    const [skillCommands, setSkillCommands] = useState<SkillCommand[]>([])
    const [skillsLoading, setSkillsLoading] = useState(false)

    const engine = registry.skillCommandQuery?.engine

    // ── `@` reference candidates (inline popover) ───────────────────────────
    const { candidates, loading: candidatesLoading } = useCandidates(
        registry.referenceKinds,
        trigger?.type === '@' ? trigger.query : '',
        { engine, pageSize: 8 },
    )

    // ── `/` skill commands: fetch once per registry/engine (§A.4) ───────────
    const skillQuery = registry.skillCommandQuery
    useEffect(() => {
        if (!skillQuery) {
            setSkillCommands([])
            return
        }
        let cancelled = false
        setSkillsLoading(true)
        api.composer
            .skillCommands({
                target_type: skillQuery.targetType,
                engine: skillQuery.engine,
                scope: 'available',
            })
            .then((res) => {
                if (cancelled) return
                setSkillCommands(
                    (res.skills ?? []).map((s) => ({
                        slug: s.slug,
                        name: s.slug,
                        description: s.description || s.name,
                        category: s.category,
                        targetType: s.target_type,
                    })),
                )
            })
            .catch(() => {
                if (!cancelled) setSkillCommands([])
            })
            .finally(() => {
                if (!cancelled) setSkillsLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [skillQuery])

    // 内置 + skill 命令：按类别分组 + 页相关排序（共享 buildCommandRows，
    // draw/doc/code/Cody 四表面同享，ADR 0015 §三-bis）。
    const commandRows: CommandRow[] = useMemo(() => {
        if (trigger?.type !== '/') return []
        return buildCommandRows({
            builtins: registry.commands,
            skills: skillCommands,
            query: trigger.query,
            surfaceTarget: registry.skillCommandQuery?.targetType,
            translate: t,
        })
    }, [trigger, registry.commands, registry.skillCommandQuery, skillCommands, t])

    const activeCount = trigger?.type === '@' ? candidates.length : commandRows.length

    // Clamp highlight when the active list length changes.
    useEffect(() => {
        setHighlight((h) => Math.min(Math.max(0, h), Math.max(0, activeCount - 1)))
    }, [activeCount])

    // Re-scan caret → open / close / re-query the trigger popover.
    const refreshTrigger = useCallback((text: string, caret: number) => {
        const before = text.slice(0, caret)
        const atIdx = before.lastIndexOf('@')
        const slashIdx = before.lastIndexOf('/')
        const symIdx = Math.max(atIdx, slashIdx)
        if (symIdx === -1) {
            setTrigger(null)
            return
        }
        // The trigger symbol must be at line start or preceded by whitespace —
        // avoids treating "a/b" paths or emails ("foo@bar") as triggers.
        const prevChar = symIdx > 0 ? before[symIdx - 1] : ''
        if (prevChar && !/\s/.test(prevChar)) {
            setTrigger(null)
            return
        }
        const fragment = before.slice(symIdx + 1)
        // Whitespace / separators terminate the fragment.
        if (/[\s,，。;；]/.test(fragment)) {
            setTrigger(null)
            return
        }
        const type = symIdx === atIdx ? '@' : '/'
        setTrigger({ type, start: symIdx, query: fragment })
    }, [])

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
    const stripTriggerFragment = useCallback(() => {
        if (!trigger) return
        const el = textareaRef.current
        const caret = el?.selectionStart ?? value.length
        const next = value.slice(0, trigger.start) + value.slice(caret)
        onChange(next)
        requestAnimationFrame(() => {
            if (!el) return
            el.focus()
            el.setSelectionRange(trigger.start, trigger.start)
        })
    }, [trigger, value, onChange])

    const confirmReference = useCallback(
        (ref: ComposerReference) => {
            // Dedup by kind+id.
            const exists = references.some((r) => r.kind === ref.kind && r.id === ref.id)
            if (!exists) onReferencesChange([...references, ref])
            stripTriggerFragment()
            setTrigger(null)
        },
        [references, onReferencesChange, stripTriggerFragment],
    )

    const selectReferenceCandidate = useCallback(
        (index: number) => {
            const c = candidates[index]
            if (!c) return
            confirmReference({ kind: c.kind, id: c.item.id, label: c.item.name })
        },
        [candidates, confirmReference],
    )

    const armCommand = useCallback(
        (row: CommandRow) => {
            stripTriggerFragment()
            setTrigger(null)
            if (row.source === 'builtin') {
                const cfg: CommandConfig | undefined = registry.commands.find(
                    (c) => c.builtin === row.key.slice('builtin:'.length),
                )
                // 内置命令选中即执行；run() 返回 true 视为已消费（不落 chip）。
                const consumed = cfg?.run?.()
                if (consumed) return
                onCommandChange({ builtin: cfg?.builtin })
            } else {
                // skill 命令：arm-the-turn，落模式 chip。
                onCommandChange({ skillSlug: row.key.slice('skill:'.length) })
            }
        },
        [registry.commands, onCommandChange, stripTriggerFragment],
    )

    const selectCommandRow = useCallback(
        (index: number) => {
            const row = commandRows[index]
            if (row) armCommand(row)
        },
        [commandRows, armCommand],
    )

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
            // IME composition guard: while composing CJK, Enter commits the
            // candidate, not the message — never submit / navigate mid-compose.
            if (e.nativeEvent.isComposing) return

            if (trigger) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setHighlight((h) => Math.min(h + 1, activeCount - 1))
                    return
                }
                if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setHighlight((h) => Math.max(h - 1, 0))
                    return
                }
                if (e.key === 'Escape') {
                    e.preventDefault()
                    setTrigger(null)
                    return
                }
                if ((e.key === 'Enter' || e.key === 'Tab') && activeCount > 0) {
                    e.preventDefault()
                    if (trigger.type === '@') selectReferenceCandidate(highlight)
                    else selectCommandRow(highlight)
                    return
                }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                onSubmit()
            }
        },
        [trigger, activeCount, highlight, selectReferenceCandidate, selectCommandRow, onSubmit],
    )

    const removeReference = useCallback(
        (ref: ComposerReference) => {
            onReferencesChange(references.filter((r) => !(r.kind === ref.kind && r.id === ref.id)))
        },
        [references, onReferencesChange],
    )

    // Resolve the armed command's display name for the chip.
    const commandLabel = useMemo(() => {
        if (!command) return null
        if (command.builtin) {
            return registry.commands.find((c) => c.builtin === command.builtin)?.name ?? command.builtin
        }
        if (command.skillSlug) {
            return skillCommands.find((s) => s.slug === command.skillSlug)?.name ?? command.skillSlug
        }
        return null
    }, [command, registry.commands, skillCommands])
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
                        onBrowseAll={() => {
                            setBrowseOpen(true)
                            setTrigger(null)
                        }}
                        browseAllLabel={t('composer.browseAll')}
                        emptyLabel={t('composer.reference.empty')}
                        loadingLabel={t('composer.loading')}
                    />
                ) : (
                    <MentionPopover
                        mode="command"
                        commands={commandRows}
                        loading={skillsLoading}
                        highlight={highlight}
                        onSelect={selectCommandRow}
                        emptyLabel={t('composer.command.empty')}
                        loadingLabel={t('composer.loading')}
                    />
                )
            ) : null}

            <BrowseModal
                open={browseOpen}
                onClose={() => setBrowseOpen(false)}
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
        </div>
    )
}
