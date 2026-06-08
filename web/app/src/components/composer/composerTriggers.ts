export type ActiveComposerTrigger = {
    type: '@' | '/'
    start: number
    query: string
}

export type ComposerTrigger = ActiveComposerTrigger | null

type RemoveComposerTriggerFragmentResult = {
    value: string
    caret: number
}

const FRAGMENT_TERMINATOR_RE = /[\s,，。;；]/

function clampCaret(value: string, caret: number) {
    return Math.min(Math.max(0, caret), value.length)
}

export function detectComposerTrigger(text: string, caret: number): ComposerTrigger {
    const safeCaret = clampCaret(text, caret)
    const before = text.slice(0, safeCaret)
    const atIdx = before.lastIndexOf('@')
    const slashIdx = before.lastIndexOf('/')
    const symIdx = Math.max(atIdx, slashIdx)
    if (symIdx === -1) return null

    const prevChar = symIdx > 0 ? before[symIdx - 1] : ''
    if (prevChar && !/\s/.test(prevChar)) return null

    const fragment = before.slice(symIdx + 1)
    if (FRAGMENT_TERMINATOR_RE.test(fragment)) return null

    return {
        type: symIdx === atIdx ? '@' : '/',
        start: symIdx,
        query: fragment,
    }
}

export function removeComposerTriggerFragment(
    value: string,
    trigger: ActiveComposerTrigger,
    caret: number,
): RemoveComposerTriggerFragmentResult {
    const safeCaret = clampCaret(value, caret)
    const start = Math.min(Math.max(0, trigger.start), safeCaret)

    return {
        value: value.slice(0, start) + value.slice(safeCaret),
        caret: start,
    }
}
