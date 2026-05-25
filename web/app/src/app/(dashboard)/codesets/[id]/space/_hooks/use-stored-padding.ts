'use client'

import { useEffect, useState } from 'react'

/**
 * task 202605242355-profile-card-share-padding
 *
 * Read-only hook that mirrors the `space.editor.padding-x` localStorage
 * key set by SpaceShell's user-tunable padding control. Other read-only
 * surfaces (e.g. ProfileCardReader on the codeset detail page) use this
 * to stay visually consistent with the user's Space preference without
 * needing their own control.
 *
 * Same-tab navigation: each consumer mounts and reads storage at mount.
 * Cross-tab sync: listens to the `storage` event, which fires in other
 * tabs when localStorage changes — same-tab writes won't trigger it,
 * which is fine because the only writer (SpaceShell) lives on a
 * different route from the readers (Profile Card etc.) and the reader
 * re-reads on mount when routed in.
 */
const STORAGE_KEY = 'space.editor.padding-x'
const MIN = 0
const MAX = 300

function parseStoredValue(raw: string | null, fallback: number): number {
    if (raw === null) return fallback
    const n = Number.parseInt(raw, 10)
    if (Number.isFinite(n) && n >= MIN && n <= MAX) return n
    return fallback
}

export function useStoredEditorPaddingX(defaultValue: number): number {
    const [value, setValue] = useState<number>(defaultValue)

    useEffect(() => {
        try {
            setValue(parseStoredValue(window.localStorage.getItem(STORAGE_KEY), defaultValue))
        } catch {
            // localStorage 不可用（iframe / 私密模式），保持默认
        }

        const onStorage = (event: StorageEvent) => {
            if (event.key !== STORAGE_KEY) return
            setValue(parseStoredValue(event.newValue, defaultValue))
        }
        window.addEventListener('storage', onStorage)
        return () => window.removeEventListener('storage', onStorage)
    }, [defaultValue])

    return value
}

export const SPACE_EDITOR_PADDING_X_DEFAULT = 160
