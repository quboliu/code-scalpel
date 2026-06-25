import { describe, expect, it } from 'vitest'
import {
    detectComposerTrigger,
    removeComposerTriggerFragment,
    type ActiveComposerTrigger,
} from '@/components/composer'

describe('composer trigger parsing', () => {
    it('detects reference and command triggers at the caret', () => {
        expect(detectComposerTrigger('@doc', 4)).toEqual({ type: '@', start: 0, query: 'doc' })
        expect(detectComposerTrigger('hello @doc', 10)).toEqual({ type: '@', start: 6, query: 'doc' })
        expect(detectComposerTrigger('/rewrite', 8)).toEqual({ type: '/', start: 0, query: 'rewrite' })
        expect(detectComposerTrigger('line\n/draw', 10)).toEqual({ type: '/', start: 5, query: 'draw' })
    })

    it('uses the nearest trigger before the caret', () => {
        expect(detectComposerTrigger('@doc /rewrite', 13)).toEqual({
            type: '/',
            start: 5,
            query: 'rewrite',
        })
    })

    it('ignores symbols that are not preceded by whitespace or line start', () => {
        expect(detectComposerTrigger('foo@bar', 7)).toBeNull()
        expect(detectComposerTrigger('a/b', 3)).toBeNull()
    })

    it('closes when the trigger fragment is terminated', () => {
        expect(detectComposerTrigger('@doc name', 9)).toBeNull()
        expect(detectComposerTrigger('/rewrite,', 9)).toBeNull()
        expect(detectComposerTrigger('/rewrite；', 9)).toBeNull()
    })

    it('detects against the provided caret instead of the whole value', () => {
        expect(detectComposerTrigger('@doc tail', 4)).toEqual({ type: '@', start: 0, query: 'doc' })
        expect(detectComposerTrigger('@doc tail', 5)).toBeNull()
    })

    it('removes the active trigger fragment and returns the next caret', () => {
        const trigger: ActiveComposerTrigger = { type: '@', start: 7, query: 'diag' }

        expect(removeComposerTriggerFragment('please @diag continue', trigger, 12)).toEqual({
            value: 'please  continue',
            caret: 7,
        })
    })

    it('clamps out-of-range carets while removing trigger fragments', () => {
        const trigger: ActiveComposerTrigger = { type: '/', start: 0, query: 'rewrite' }

        expect(removeComposerTriggerFragment('/rewrite', trigger, 99)).toEqual({
            value: '',
            caret: 0,
        })
    })
})
