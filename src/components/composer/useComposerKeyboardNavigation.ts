'use client'

import { useCallback, useEffect, useState } from 'react'

export type ComposerKeyboardMode = '@' | '/' | null

type UseComposerKeyboardNavigationOptions = {
    mode: ComposerKeyboardMode
    activeCount: number
    onClose: () => void
    onSelectReference: (index: number) => void
    onSelectCommand: (index: number) => void
    onSubmit: () => void
}

export function clampComposerHighlight(highlight: number, activeCount: number): number {
    return Math.min(Math.max(0, highlight), Math.max(0, activeCount - 1))
}

export function moveComposerHighlight(highlight: number, activeCount: number, delta: number): number {
    return clampComposerHighlight(highlight + delta, activeCount)
}

export function useComposerKeyboardNavigation({
    mode,
    activeCount,
    onClose,
    onSelectReference,
    onSelectCommand,
    onSubmit,
}: UseComposerKeyboardNavigationOptions) {
    const [highlight, setHighlight] = useState(0)

    useEffect(() => {
        setHighlight((current) => clampComposerHighlight(current, activeCount))
    }, [activeCount])

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
            // IME composition guard: while composing CJK, Enter commits the
            // candidate, not the message — never submit / navigate mid-compose.
            if (e.nativeEvent.isComposing) return

            if (mode) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setHighlight((current) => moveComposerHighlight(current, activeCount, 1))
                    return
                }
                if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setHighlight((current) => moveComposerHighlight(current, activeCount, -1))
                    return
                }
                if (e.key === 'Escape') {
                    e.preventDefault()
                    onClose()
                    return
                }
                if ((e.key === 'Enter' || e.key === 'Tab') && activeCount > 0) {
                    e.preventDefault()
                    if (mode === '@') onSelectReference(highlight)
                    else onSelectCommand(highlight)
                    return
                }
            }

            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                onSubmit()
            }
        },
        [mode, activeCount, highlight, onClose, onSelectReference, onSelectCommand, onSubmit],
    )

    return {
        highlight,
        handleKeyDown,
    }
}
