import { useCallback, useEffect, useMemo, useState } from 'react'

import type { CardsGraphModel } from '../../lib/cardsModel'
import {
    buildCardsDiffOverlay,
    CARDS_DIFF_FILES_STORAGE_KEY,
    parseCardsDiffFilesFromSearch,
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
        changedNodeIds,
        affectedNodeIds,
        toggleDiffMode,
    }
}
