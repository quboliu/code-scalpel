import { redirect } from 'next/navigation'

type Search = Record<string, string | string[] | undefined>

export default function LegacyCodesetSubroutePage({
    params,
    searchParams,
}: {
    params: { id: string; legacy: string[] }
    searchParams: Search
}) {
    const [head, child] = params.legacy ?? []
    const qs = new URLSearchParams()

    switch (head) {
        case 'files': {
            const path = one(searchParams.path) || one(searchParams.open)
            if (path) qs.set('path', path)
            copyMany(searchParams, qs, ['line', 'col'])
            redirectTo(params.id, 'files', qs)
            break
        }
        case 'space':
            copy(searchParams, qs, 'path')
            redirectTo(params.id, 'space', qs)
            break
        case 'graph': {
            const view = one(searchParams.view)
            if (child === 'cards' || view === 'cards') qs.set('view', 'cards')
            if (child === 'catalog') redirectTo(params.id, 'catalog', qs)
            if (child === 'explorer') redirectTo(params.id, 'explorer', qs)
            if (child === 'query') redirectTo(params.id, 'query', qs)
            if (child === 'insights') redirectTo(params.id, 'insights', qs)
            if (child === 'analysis') redirectTo(params.id, 'analysis', qs)
            redirectTo(params.id, 'graph', qs)
            break
        }
        case 'lexicon':
            copyMany(searchParams, qs, ['q', 'domain', 'scope', 'scope_ref', 'entry_kind', 'page'])
            redirectTo(params.id, 'lexicon', qs)
            break
        case 'qa':
            qs.set('qa', '1')
            redirectTo(params.id, 'files', qs)
            break
        case 'catalog':
        case 'explorer':
        case 'query':
        case 'insights':
        case 'analysis':
        case 'agent':
            copyMany(searchParams, qs, ['type', 'q', 'search', 'panel'])
            redirectTo(params.id, head, qs)
            break
        case 'upload':
            qs.set('action', 'upload')
            redirect(`/codesets/${params.id}?${qs.toString()}`)
            break
        default:
            redirect(`/codesets/${params.id}`)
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
