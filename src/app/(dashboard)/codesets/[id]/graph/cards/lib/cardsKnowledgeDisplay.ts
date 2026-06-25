import { normalizeSourcePath } from './cardsViewUtils'

export function cleanCardsKnowledgeDisplayText(value: unknown): string {
    if (!isNonEmptyString(value)) return ''
    return value
        .replace(/(?:[A-Za-z]:)?\/?[^\s,，。;；)]*\/source\/([^\s,，。;；)]+)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim()
}

export function cleanCardsKnowledgeDisplayPath(value: unknown): string {
    if (!isNonEmptyString(value)) return ''
    return cleanCardsKnowledgeDisplayText(normalizeSourcePath(value))
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0
}
