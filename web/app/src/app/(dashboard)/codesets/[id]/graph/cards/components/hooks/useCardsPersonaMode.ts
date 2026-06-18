import { useCallback, useState } from 'react'

export type CardsPersonaMode = 'overview' | 'learn' | 'deepDive'

export function useCardsPersonaMode() {
    const [personaMode, setPersonaMode] = useState<CardsPersonaMode>('overview')

    const setOverviewMode = useCallback(() => setPersonaMode('overview'), [])
    const setLearnMode = useCallback(() => setPersonaMode('learn'), [])
    const setDeepDiveMode = useCallback(() => setPersonaMode('deepDive'), [])

    return {
        personaMode,
        setOverviewMode,
        setLearnMode,
        setDeepDiveMode,
    }
}
