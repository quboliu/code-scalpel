import type { CardsGraphIssue } from './cardsModel'

export function appendCardsRuntimeIssues(current: CardsGraphIssue[], incoming: CardsGraphIssue[]): CardsGraphIssue[] {
    if (incoming.length === 0) return current
    const seen = new Set(current.map(issueKey))
    const fresh = incoming.filter((issue) => {
        const key = issueKey(issue)
        if (seen.has(key)) return false
        seen.add(key)
        return true
    })
    return fresh.length === 0 ? current : [...current, ...fresh]
}

function issueKey(issue: CardsGraphIssue): string {
    return `${issue.level}|${issue.category}|${issue.message}`
}
