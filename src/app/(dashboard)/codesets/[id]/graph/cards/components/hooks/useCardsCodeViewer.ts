import { useCallback, useState } from 'react'

import type { CardsSelection } from '../../lib/cardsModel'
import type { CodeViewerSelection } from '../../lib/cardsViewTypes'

export function useCardsCodeViewer() {
    const [codeViewerSelection, setCodeViewerSelection] = useState<CodeViewerSelection | null>(null)
    const [codeViewerExpanded, setCodeViewerExpanded] = useState(false)

    const openCodeViewer = useCallback((selection: CardsSelection) => {
        if (selection.kind === 'file') {
            setCodeViewerSelection({ kind: 'file', file: selection.file })
            setCodeViewerExpanded(false)
        } else if (selection.kind === 'symbol') {
            setCodeViewerSelection({ kind: 'symbol', symbol: selection.symbol, file: selection.file })
            setCodeViewerExpanded(false)
        }
    }, [])

    const closeCodeViewer = useCallback(() => {
        setCodeViewerSelection(null)
        setCodeViewerExpanded(false)
    }, [])

    const expandCodeViewer = useCallback(() => setCodeViewerExpanded(true), [])
    const collapseCodeViewer = useCallback(() => setCodeViewerExpanded(false), [])

    return {
        codeViewerSelection,
        codeViewerExpanded,
        openCodeViewer,
        closeCodeViewer,
        expandCodeViewer,
        collapseCodeViewer,
    }
}
