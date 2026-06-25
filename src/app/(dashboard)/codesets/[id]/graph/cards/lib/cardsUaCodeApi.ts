import { resolveApiBase } from '@/lib/api'

import type { CardsGraphIssue, CardsGraphModel } from './cardsModel'
import {
    adaptCardsUaCodeGraph,
    type CardsUaCodeAdapterDiagnostic,
    type CardsUaCodeAdapterDiagnosticCode,
} from './cardsUaCodeAdapter'

export type CardsUaCodeSourceStatus = 'loaded' | 'missing' | 'invalid' | 'request_error'

export type CardsUaCodeSourceDiagnosticCode =
    | 'not_found'
    | 'not_implemented'
    | 'no_content'
    | 'request_error'
    | 'invalid_json'
    | CardsUaCodeAdapterDiagnosticCode

export type CardsUaCodeSourceDiagnostic = {
    code: CardsUaCodeSourceDiagnosticCode
    message: string
    endpoint?: string
    status?: number
    nodeId?: string
    edgeType?: string
    source?: string
    target?: string
    missingEndpoint?: 'source' | 'target' | 'both'
}

export type CardsUaCodeSourceResult = {
    status: CardsUaCodeSourceStatus
    model: CardsGraphModel | null
    diagnostics: CardsUaCodeSourceDiagnostic[]
    endpoint?: string
    attemptedEndpoints: string[]
}

export type CardsUaCodeFetchOptions = {
    endpointPaths?: string[]
}

export const DEFAULT_CARDS_UA_CODE_ENDPOINT_PATHS = [
    '/projects/:projectId/graph/code',
    '/projects/:projectId/graph/cards/code',
] as const

export async function fetchOptionalCardsUaCodeGraph(
    projectId: string,
    signal?: AbortSignal,
    options: CardsUaCodeFetchOptions = {},
): Promise<CardsUaCodeSourceResult> {
    const endpointPaths = options.endpointPaths ?? [...DEFAULT_CARDS_UA_CODE_ENDPOINT_PATHS]
    const attemptedEndpoints: string[] = []
    const diagnostics: CardsUaCodeSourceDiagnostic[] = []

    for (const endpointPath of endpointPaths) {
        const endpoint = resolveCodeEndpoint(projectId, endpointPath)
        attemptedEndpoints.push(endpoint)

        let response: Response
        try {
            response = await fetch(endpoint, { headers: authHeaders(), signal })
        } catch (err) {
            if (isAbortError(err)) throw err
            return {
                status: 'request_error',
                model: null,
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
                message: `UA code graph endpoint not found: ${endpoint}.`,
            })
            continue
        }

        if (response.status === 501) {
            diagnostics.push({
                code: 'not_implemented',
                endpoint,
                status: response.status,
                message: `UA code graph endpoint is not implemented: ${endpoint}.`,
            })
            continue
        }

        if (response.status === 204) {
            diagnostics.push({
                code: 'no_content',
                endpoint,
                status: response.status,
                message: `UA code graph has no content: ${endpoint}.`,
            })
            return {
                status: 'missing',
                model: null,
                endpoint,
                attemptedEndpoints,
                diagnostics,
            }
        }

        if (!response.ok) {
            const detail = await readErrorDetail(response)
            return {
                status: 'request_error',
                model: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: [{
                    code: 'request_error',
                    endpoint,
                    status: response.status,
                    message: detail
                        ? `UA code graph request failed: ${response.status} ${detail}`
                        : `UA code graph request failed: ${response.status}`,
                }],
            }
        }

        const payload = await readJsonPayload(response, endpoint)
        if (!payload.ok) {
            return {
                status: 'invalid',
                model: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: [payload.diagnostic],
            }
        }

        const adapted = await adaptCardsUaCodeGraph(extractCodeGraphPayload(payload.value))
        const sourceDiagnostics = adapted.diagnostics.map((diagnostic) => adapterDiagnosticToSourceDiagnostic(diagnostic, endpoint))
        if (!adapted.model || sourceDiagnostics.some((diagnostic) => diagnostic.code === 'invalid_graph')) {
            return {
                status: 'invalid',
                model: null,
                endpoint,
                attemptedEndpoints,
                diagnostics: sourceDiagnostics,
            }
        }

        return {
            status: 'loaded',
            model: adapted.model,
            endpoint,
            attemptedEndpoints,
            diagnostics: sourceDiagnostics,
        }
    }

    return {
        status: 'missing',
        model: null,
        attemptedEndpoints,
        diagnostics,
    }
}

export function cardsUaCodeSourceDiagnosticsToIssues(
    result: CardsUaCodeSourceResult,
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
            category: 'code-source',
            message: diagnostic.message,
        } satisfies CardsGraphIssue]
    })
}

function resolveCodeEndpoint(projectId: string, endpointPath: string): string {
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
): Promise<{ ok: true; value: unknown } | { ok: false; diagnostic: CardsUaCodeSourceDiagnostic }> {
    try {
        return { ok: true, value: await response.json() }
    } catch {
        return {
            ok: false,
            diagnostic: {
                code: 'invalid_json',
                endpoint,
                status: response.status,
                message: `UA code graph response is not valid JSON: ${endpoint}.`,
            },
        }
    }
}

function extractCodeGraphPayload(value: unknown): unknown {
    if (!isRecord(value)) return value
    return value.graph ?? value.codeGraph ?? value.code_graph ?? value
}

function adapterDiagnosticToSourceDiagnostic(
    diagnostic: CardsUaCodeAdapterDiagnostic,
    endpoint: string,
): CardsUaCodeSourceDiagnostic {
    return {
        ...diagnostic,
        endpoint,
    }
}

function isAdapterCorrection(code: CardsUaCodeSourceDiagnosticCode): boolean {
    return code === 'duplicate_node'
        || code === 'unanchored_symbol'
        || code === 'dangling_edge'
        || code === 'self_loop_edge'
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}
