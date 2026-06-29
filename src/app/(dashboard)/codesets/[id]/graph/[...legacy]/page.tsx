import { redirect } from 'next/navigation'

type Search = Record<string, string | string[] | undefined>

export default function LegacyGraphSubroutePage({
    params,
    searchParams,
}: {
    params: { id: string; legacy: string[] }
    searchParams: Search
}) {
    const [head] = params.legacy ?? []
    const qs = new URLSearchParams()

    switch (head) {
        case 'cards':
            copyMany(searchParams, qs, ['layer', 'node', 'q'])
            qs.set('view', 'cards')
            redirectTo(params.id, 'graph', qs)
            break
        case 'map':
            copyMany(searchParams, qs, ['layer', 'node', 'q'])
            redirectTo(params.id, 'graph', qs)
            break
        case 'catalog':
        case 'explorer':
        case 'query':
        case 'insights':
        case 'analysis':
            copyMany(searchParams, qs, ['type', 'q', 'search', 'panel'])
            redirectTo(params.id, head, qs)
            break
        default:
            redirect(`/codesets/${params.id}/graph`)
    }
}

function redirectTo(projectId: string, path: string, search: URLSearchParams): never {
    const query = search.toString()
    redirect(`/codesets/${projectId}/${path}${query ? `?${query}` : ''}`)
}

function one(value: string | string[] | undefined): string {
    return Array.isArray(value) ? value[0] ?? '' : value ?? ''
}

function copy(from: Search, to: URLSearchParams, key: string) {
    const value = one(from[key])
    if (value) to.set(key, value)
}

function copyMany(from: Search, to: URLSearchParams, keys: string[]) {
    keys.forEach((key) => copy(from, to, key))
}
