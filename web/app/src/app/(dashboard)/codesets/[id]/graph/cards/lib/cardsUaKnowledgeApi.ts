import { resolveApiBase } from '@/lib/api'

import type { CardsGraphIssue } from './cardsModel'
import type { CardsKnowledgeGraph } from './cardsKnowledgeGraph'
import {
    adaptCardsUaKnowledgeGraph,
    type CardsUaKnowledgeAdapterDiagnostic,
    type CardsUaKnowledgeAdapterDiagnosticCode,
} from './cardsUaKnowledgeAdapter'

export type CardsUaKnowledgeSourceStatus = 'loaded' | 'missing' | 'invalid' | 'request_error'

export type CardsUaKnowledgeSourceDiagnosticCode =
    | 'not_found'
    | 'not_implemented'
    | 'no_content'
    | 'request_error'
    | 'invalid_json'
    | CardsUaKnowledgeAdapterDiagnosticCode

export type CardsUaKnowledgeSourceDiagnostic = {
    code: CardsUaKnowledgeSourceDiagnosticCode
    message: string
    endpoint?: string
    status?: number
    nodeId?: string
    edgeId?: string
    edgeType?: string
    source?: string
    target?: string
    missingEndpoint?: 'source' | 'target' | 'both'
}

export type CardsUaKnowledgeSourceResult = {
    status: CardsUaKnowledgeSourceStatus
    graph: CardsKnowledgeGraph | null
    diagnostics: CardsUaKnowledgeSourceDiagnostic[]
    endpoint?: string
    attemptedEndpoints: string[]
}

export type CardsUaKnowledgeFetchOptions = {
    endpointPaths?: string[]
}

export const DEFAULT_CARDS_UA_KNOWLEDGE_ENDPOINT_PATHS = [
    '/projects/:projectId/graph/knowledge',
    '/projects/:projectId/graph/cards/knowledge',
] as const

export async function fetchOptionalCardsUaKnowledgeGraph(
    projectId: string,
    signal?: AbortSignal,
    options: CardsUaKnowledgeFetchOptions = {},
): Promise<CardsUaKnowledgeSourceResult> {
    const endpointPaths = options.endpointPaths ?? [...DEFAULT_CARDS_UA_KNOWLEDGE_ENDPOINT_PATHS]
    const attemptedEndpoints: string[] = []
    const diagnostics: CardsUaKnowledgeSourceDiagnostic[] = []

    for (const endpointPath of endpointPaths) {
        const endpoint = resolveKnowledgeEndpoint(projectId, endpointPath)
        attemptedEndpoints.push(endpoint)

        let response: Response
        try {
            response = await fetch(endpoint, { headers: authHeaders(), signal })
        } catch (err) {
            if (isAbortError(err)) throw err
            return {
                status: 'request_error',
                graph: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: [{
                    code: 'request_error',
                    endpoint,
                    message: err instanceof Error ? err.message : String(err),
                }],
            }
        }

        if (response.status === 404) {
            diagnostics.push({
                code: 'not_found',
                endpoint,
                status: response.status,
                message: `UA knowledge graph endpoint not found: ${endpoint}.`,
            })
            continue
        }

        if (response.status === 501) {
            diagnostics.push({
                code: 'not_implemented',
                endpoint,
                status: response.status,
                message: `UA knowledge graph endpoint is not implemented: ${endpoint}.`,
            })
            continue
        }

        if (response.status === 204) {
            diagnostics.push({
                code: 'no_content',
                endpoint,
                status: response.status,
                message: `UA knowledge graph has no content: ${endpoint}.`,
            })
            return {
                status: 'missing',
                graph: null,
                endpoint,
                attemptedEndpoints,
                diagnostics,
            }
        }

        if (!response.ok) {
            const detail = await readErrorDetail(response)
            return {
                status: 'request_error',
                graph: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: [{
                    code: 'request_error',
                    endpoint,
                    status: response.status,
                    message: detail
                        ? `UA knowledge graph request failed: ${response.status} ${detail}`
                        : `UA knowledge graph request failed: ${response.status}`,
                }],
            }
        }

        const payload = await readJsonPayload(response, endpoint)
        if (!payload.ok) {
            return {
                status: 'invalid',
                graph: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: [payload.diagnostic],
            }
        }

        const adapted = adaptCardsUaKnowledgeGraph(extractKnowledgeGraphPayload(payload.value))
        const sourceDiagnostics = adapted.diagnostics.map((diagnostic) => adapterDiagnosticToSourceDiagnostic(diagnostic, endpoint))
        if (sourceDiagnostics.some((diagnostic) => diagnostic.code === 'invalid_graph')) {
            return {
                status: 'invalid',
                graph: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: sourceDiagnostics,
            }
        }

        return {
            status: 'loaded',
            graph: adapted.graph,
            endpoint,
            attemptedEndpoints,
            diagnostics: sourceDiagnostics,
        }
    }

    return {
        status: 'missing',
        graph: null,
        attemptedEndpoints,
        diagnostics,
    }
}

export function cardsUaKnowledgeSourceDiagnosticsToIssues(
    result: CardsUaKnowledgeSourceResult,
): CardsGraphIssue[] {
    return result.diagnostics.flatMap((diagnostic) => {
        if (
            diagnostic.code === 'not_found'
            || diagnostic.code === 'not_implemented'
            || diagnostic.code === 'no_content'
        ) {
            return []
        }

        return [{
            level: isAdapterCorrection(diagnostic.code) ? 'auto-corrected' : 'dropped',
            category: 'knowledge-source',
            message: diagnostic.message,
        } satisfies CardsGraphIssue]
    })
}

function resolveKnowledgeEndpoint(projectId: string, endpointPath: string): string {
    const path = endpointPath.replace(':projectId', projectId)
    return `${resolveApiBase()}${path}`
}

function authHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
    return token ? { Authorization: `Bearer ${token}` } : {}
}

function isAbortError(err: unknown): boolean {
    return err instanceof DOMException && err.name === 'AbortError'
}

async function readErrorDetail(response: Response): Promise<string> {
    try {
        const contentType = response.headers.get('content-type') ?? ''
        if (contentType.includes('application/json')) {
            const payload = await response.json() as { error?: unknown; details?: unknown }
            const error = typeof payload.error === 'string' ? payload.error : ''
            const details = typeof payload.details === 'string' ? payload.details : ''
            return [error, details].filter(Boolean).join(' - ')
        }
        return (await response.text()).trim().slice(0, 240)
    } catch {
        return ''
    }
}

async function readJsonPayload(
    response: Response,
    endpoint: string,
): Promise<{ ok: true; value: unknown } | { ok: false; diagnostic: CardsUaKnowledgeSourceDiagnostic }> {
    try {
        return { ok: true, value: await response.json() }
    } catch {
        return {
            ok: false,
            diagnostic: {
                code: 'invalid_json',
                endpoint,
                status: response.status,
                message: `UA knowledge graph response is not valid JSON: ${endpoint}.`,
            },
        }
    }
}

function extractKnowledgeGraphPayload(value: unknown): unknown {
    if (!isRecord(value)) return value
    return value.graph ?? value.knowledgeGraph ?? value.knowledge_graph ?? value
}

function adapterDiagnosticToSourceDiagnostic(
    diagnostic: CardsUaKnowledgeAdapterDiagnostic,
    endpoint: string,
): CardsUaKnowledgeSourceDiagnostic {
    return {
        ...diagnostic,
        endpoint,
    }
}

function isAdapterCorrection(code: CardsUaKnowledgeSourceDiagnosticCode): boolean {
    return code === 'duplicate_node'
        || code === 'dangling_edge'
        || code === 'self_loop_edge'
        || code === 'dangling_tour_node'
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}
