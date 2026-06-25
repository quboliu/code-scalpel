'use client'

import { api } from '@/lib/api'
import type { CandidateItem, CandidateList, CandidateQuery, ReferenceKind } from './types'

const DEFAULT_PAGE_SIZE = 8
const LABEL_LOOKUP_PAGE_SIZE = 50

type DiagramSetScope = 'mine' | 'public'
type DiagramSourceKind = 'builtin' | 'user' | 'ai_generated'

type DiagramSetFetchOptions = {
    scope?: DiagramSetScope
    sourceKind?: DiagramSourceKind
}

function pageSizeOf(query: CandidateQuery, fallback = DEFAULT_PAGE_SIZE): number {
    return query.pageSize ?? fallback
}

function mapCodesetCandidate(project: {
    id: string
    name: string
    language?: string | null
    description?: string | null
}): CandidateItem {
    return {
        id: project.id,
        name: project.name,
        meta: { sub: project.language ?? undefined, description: project.description || undefined },
    }
}

function mapDiagramSetCandidate(diagram: {
    id: string
    name: string
    engine?: string
    thumbnail?: string
    source?: string
    summary?: string | null
    description?: string | null
}): CandidateItem {
    return {
        id: diagram.id,
        name: diagram.name,
        meta: {
            engine: diagram.engine,
            thumbnail: diagram.thumbnail,
            source: diagram.source,
            description: diagram.summary || diagram.description || undefined,
        },
    }
}

function mapDocumentCandidate(document: {
    id: string
    title: string
    markdown?: string
    word_count?: number
}): CandidateItem {
    return {
        id: document.id,
        name: document.title,
        meta: { preview: document.markdown, count: document.word_count },
    }
}

function mapWritingParadigmCandidate(template: {
    id: string
    template_name: string
    version_no: number
    body_markdown?: string
}): CandidateItem {
    return {
        id: template.id,
        name: `${template.template_name} v${template.version_no}`,
        meta: { preview: template.body_markdown },
    }
}

function mapDiagramParadigmCandidate(paradigm: {
    id: string
    name: string
    engine?: string
    description?: string | null
}): CandidateItem {
    return {
        id: paradigm.id,
        name: paradigm.name,
        meta: {
            engine: paradigm.engine,
            sub: paradigm.description ?? undefined,
            description: paradigm.description ?? undefined,
        },
    }
}

function mapMyMarkdownFileCandidate(file: {
    id: string
    name: string
    path: string
    project_id: string
    project_name?: string | null
    file_kind?: string
}): CandidateItem {
    return {
        id: file.id,
        name: file.name,
        meta: {
            sub: `${file.project_name ?? file.project_id} · ${file.path}`,
            description: file.path,
            file_kind: file.file_kind,
            project_id: file.project_id,
        },
    }
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
    const seen = new Set<string>()
    return items.filter((item) => {
        if (seen.has(item.id)) return false
        seen.add(item.id)
        return true
    })
}

export async function fetchCodesetCandidates(query: CandidateQuery): Promise<CandidateList> {
    const res = await api.composer.candidatesCodeset({
        q: query.q,
        page_size: pageSizeOf(query),
    })
    return { items: (res.projects ?? []).map(mapCodesetCandidate) }
}

export async function fetchDiagramSetCandidates(
    query: CandidateQuery,
    opts: DiagramSetFetchOptions = {},
): Promise<CandidateList> {
    const res = await api.composer.candidatesDiagramSet({
        q: query.q,
        engine: query.engine,
        page_size: pageSizeOf(query),
        scope: opts.scope,
        source_kind: opts.sourceKind,
    })
    return { items: (res.items ?? []).map(mapDiagramSetCandidate) }
}

export async function fetchDiagramSetWithBuiltinCandidates(query: CandidateQuery): Promise<CandidateList> {
    const pageSize = pageSizeOf(query)
    const [mine, builtin] = await Promise.all([
        api.composer.candidatesDiagramSet({
            q: query.q,
            engine: query.engine,
            page_size: pageSize,
            scope: 'mine',
        }),
        api.composer.candidatesDiagramSet({
            q: query.q,
            engine: query.engine,
            page_size: pageSize,
            scope: 'public',
            source_kind: 'builtin',
        }),
    ])
    return {
        items: uniqueById([...(mine.items ?? []), ...(builtin.items ?? [])]).map(mapDiagramSetCandidate),
    }
}

export async function fetchDocumentCandidates(query: CandidateQuery): Promise<CandidateList> {
    const res = await api.composer.candidatesDocument({
        q: query.q,
        page_size: pageSizeOf(query),
    })
    return { items: (res.documents ?? []).map(mapDocumentCandidate) }
}

export async function fetchWritingParadigmCandidates(query: CandidateQuery): Promise<CandidateList> {
    const res = await api.composer.candidatesWritingParadigm({
        q: query.q,
        page_size: pageSizeOf(query),
    })
    return { items: (res.templates ?? []).map(mapWritingParadigmCandidate) }
}

export async function fetchDiagramParadigmCandidates(query: CandidateQuery): Promise<CandidateList> {
    const res = await api.composer.candidatesDiagramParadigm({
        q: query.q,
        engine: query.engine,
        page_size: pageSizeOf(query),
    })
    return { items: (res.paradigms ?? []).map(mapDiagramParadigmCandidate) }
}

export async function fetchMyMarkdownFileCandidates(query: CandidateQuery): Promise<CandidateList> {
    const res = await api.space.listMyFiles({
        kinds: 'markdown',
        q: query.q,
        page_size: pageSizeOf(query),
    })
    return { items: (res.items ?? []).map(mapMyMarkdownFileCandidate) }
}

export async function fetchProjectSymbolCandidates(projectId: string, query: CandidateQuery): Promise<CandidateList> {
    const res = await api.composer.candidatesSymbol({
        projectId,
        q: query.q,
        page_size: pageSizeOf(query),
    })
    return {
        items: (res.items ?? []).map((entity) => ({
            id: entity.element_id,
            name: entity.name,
            meta: {
                sub:
                    entity.file && entity.start_line
                        ? `${entity.file}:${entity.start_line}`
                        : entity.qualified_name || undefined,
                description: entity.qualified_name,
            },
        })),
    }
}

export async function fetchProjectFileCandidates(projectId: string, query: CandidateQuery): Promise<CandidateList> {
    const files = await api.composer.candidatesFile({
        projectId,
        q: query.q,
        page_size: pageSizeOf(query),
    })
    return {
        items: files.map((file) => ({
            id: file.path,
            name: file.name,
            meta: { sub: file.path },
        })),
    }
}

export async function fetchReferenceLabel(kind: ReferenceKind, id: string): Promise<string | null> {
    try {
        const query: CandidateQuery = { q: '', pageSize: LABEL_LOOKUP_PAGE_SIZE }
        let candidates: CandidateList
        switch (kind) {
            case 'codeset':
                candidates = await fetchCodesetCandidates(query)
                break
            case 'diagram_set':
                candidates = await fetchDiagramSetWithBuiltinCandidates(query)
                break
            case 'document':
                candidates = await fetchDocumentCandidates(query)
                break
            case 'writing_paradigm':
                candidates = await fetchWritingParadigmCandidates(query)
                break
            case 'diagram_paradigm':
                candidates = await fetchDiagramParadigmCandidates(query)
                break
            case 'file':
                candidates = await fetchMyMarkdownFileCandidates(query)
                break
            case 'symbol':
                return null
            default:
                return null
        }
        return candidates.items.find((item) => item.id === id)?.name ?? null
    } catch {
        return null
    }
}
