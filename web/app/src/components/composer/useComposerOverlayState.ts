'use client'

import { useCallback, useState } from 'react'
import { detectComposerTrigger, type ComposerTrigger } from './composerTriggers'

export type ComposerOverlayState = {
    trigger: ComposerTrigger
    browseOpen: boolean
}

export type ComposerOverlayAction =
    | { type: 'refresh-trigger'; text: string; caret: number }
    | { type: 'close-trigger' }
    | { type: 'open-browse-all' }
    | { type: 'close-browse-all' }

export const initialComposerOverlayState: ComposerOverlayState = {
    trigger: null,
    browseOpen: false,
}

export function reduceComposerOverlayState(
    state: ComposerOverlayState,
    action: ComposerOverlayAction,
): ComposerOverlayState {
    switch (action.type) {
        case 'refresh-trigger':
            return {
                ...state,
                trigger: detectComposerTrigger(action.text, action.caret),
            }
        case 'close-trigger':
            return {
                ...state,
                trigger: null,
            }
        case 'open-browse-all':
            return {
                trigger: null,
                browseOpen: true,
            }
        case 'close-browse-all':
            return {
                ...state,
                browseOpen: false,
            }
    }
}

export function useComposerOverlayState() {
    const [state, setState] = useState<ComposerOverlayState>(initialComposerOverlayState)

    const refreshTrigger = useCallback((text: string, caret: number) => {
        setState((current) => reduceComposerOverlayState(current, { type: 'refresh-trigger', text, caret }))
    }, [])

    const closeTrigger = useCallback(() => {
        setState((current) => reduceComposerOverlayState(current, { type: 'close-trigger' }))
    }, [])

    const openBrowseAll = useCallback(() => {
        setState((current) => reduceComposerOverlayState(current, { type: 'open-browse-all' }))
    }, [])

    const closeBrowseAll = useCallback(() => {
        setState((current) => reduceComposerOverlayState(current, { type: 'close-browse-all' }))
    }, [])

    return {
        trigger: state.trigger,
        browseOpen: state.browseOpen,
        refreshTrigger,
        closeTrigger,
        openBrowseAll,
        closeBrowseAll,
    }
}
