import { useCallback, useEffect, useMemo, useState } from 'react'

import type { CardsGraphModel } from '../../lib/cardsModel'
import {
    buildCardsDiffOverlay,
    CARDS_DIFF_FILES_STORAGE_KEY,
    parseCardsDiffFilesFromSearch,
    parseCardsDiffFilesText,
} from '../../lib/cardsDiffOverlay'

export function useCardsDiffOverlay(model: CardsGraphModel) {
    const [diffMode, setDiffMode] = useState(false)
    const [changedFiles, setChangedFiles] = useState<string[]>([])
    const overlay = useMemo(() => buildCardsDiffOverlay(model, changedFiles), [changedFiles, model])
    const changedNodeIds = overlay.changedNodeIds
    const affectedNodeIds = overlay.affectedNodeIds
    const hasDiff = changedNodeIds.size > 0

    useEffect(() => {
        if (typeof window === 'undefined') return
        setChangedFiles(parseCardsDiffFilesFromSearch(
            window.location.search,
            window.localStorage.getItem(CARDS_DIFF_FILES_STORAGE_KEY),
        ))
    }, [])

    useEffect(() => {
        if (!hasDiff) setDiffMode(false)
    }, [hasDiff])

    const applyChangedFilesText = useCallback((value: string) => {
        const nextChangedFiles = parseCardsDiffFilesText(value)
        setChangedFiles(nextChangedFiles)
        persistChangedFiles(nextChangedFiles)
        removeDiffSearchParams()
    }, [])

    const clearChangedFiles = useCallback(() => {
        setChangedFiles([])
        setDiffMode(false)
        persistChangedFiles([])
        removeDiffSearchParams()
    }, [])

    const toggleDiffMode = useCallback(() => {
        if (!hasDiff) {
            setDiffMode(false)
            return
        }
        setDiffMode((current) => !current)
    }, [hasDiff])

    return {
        diffMode: hasDiff ? diffMode : false,
        overlay,
        changedFiles,
        changedNodeIds,
        affectedNodeIds,
        applyChangedFilesText,
        clearChangedFiles,
        toggleDiffMode,
    }
}

function persistChangedFiles(changedFiles: string[]): void {
    if (typeof window === 'undefined') return
    if (changedFiles.length === 0) {
        window.localStorage.removeItem(CARDS_DIFF_FILES_STORAGE_KEY)
        return
    }
    window.localStorage.setItem(CARDS_DIFF_FILES_STORAGE_KEY, JSON.stringify(changedFiles))
}

function removeDiffSearchParams(): void {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const before = url.search
    url.searchParams.delete('diffFiles')
    url.searchParams.delete('changedFiles')
    if (url.search === before) return
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}
