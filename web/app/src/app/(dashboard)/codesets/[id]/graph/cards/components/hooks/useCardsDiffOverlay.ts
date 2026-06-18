import { useCallback, useMemo, useState } from 'react'

export function useCardsDiffOverlay() {
    const [diffMode, setDiffMode] = useState(false)
    const changedNodeIds = useMemo(() => new Set<string>(), [])
    const affectedNodeIds = useMemo(() => new Set<string>(), [])
    const hasDiff = changedNodeIds.size > 0

    const toggleDiffMode = useCallback(() => {
        if (!hasDiff) {
            setDiffMode(false)
            return
        }
        setDiffMode((current) => !current)
    }, [hasDiff])

    return {
        diffMode: hasDiff ? diffMode : false,
        changedNodeIds,
        affectedNodeIds,
        toggleDiffMode,
    }
}
