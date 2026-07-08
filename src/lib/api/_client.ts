import { getRuntimeConfig } from '@/lib/runtime-config';
import { CSRF_COOKIE, CSRF_HEADER } from '@/lib/authConstants';

function normalizeApiBase(input: string) {
    const trimmed = input.replace(/\/+$/, '');
    return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export function resolveApiBase() {
    const configured = getRuntimeConfig().apiUrl;
    // 显式配置绝对地址 → 直连/独立后端 override（直连 :3000 调试、独立后端等场景）。
    if (configured) {
        return normalizeApiBase(configured);
    }
    // 浏览器默认：同源相对 base，经边缘反代（Caddy :8000）路由到后端。
    // 消灭 per-host 的 apiUrl 绝对地址硬编码，并天然免除 CORS 预检。
    if (typeof window !== 'undefined') {
        return '/api/v1';
    }
    // SSR 兜底：相对地址服务端无法 fetch，回退容器内视角的后端地址。
    return normalizeApiBase(process.env.CS_BACKEND_URL ?? 'http://localhost:8080');
}

function normalizeEndpoint(endpoint: string) {
    return endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
}

export function resolveCsApiUrl(endpoint: string) {
    if (!endpoint) return endpoint;
    if (endpoint.startsWith('/api/cs/')) return endpoint;
    if (endpoint.startsWith('/api/v1/')) return `/api/cs${endpoint.slice('/api/v1'.length)}`;
    if (/^https?:\/\//.test(endpoint)) {
        try {
            const url = new URL(endpoint);
            const apiIndex = url.pathname.indexOf('/api/v1/');
            if (apiIndex >= 0) {
                return `/api/cs${url.pathname.slice(apiIndex + '/api/v1'.length)}${url.search}`;
            }
        } catch {
            return endpoint;
        }
        return endpoint;
    }
    return `/api/cs${normalizeEndpoint(endpoint)}`;
}

function mergeHeaders(...sources: Array<HeadersInit | undefined>) {
    const headers = new Headers();
    for (const source of sources) {
        if (!source) continue;
        new Headers(source).forEach((value, key) => headers.set(key, value));
    }
    return headers;
}

function unsafeMethod(method?: string) {
    const normalized = (method || 'GET').toUpperCase();
    return normalized !== 'GET' && normalized !== 'HEAD' && normalized !== 'OPTIONS';
}

function readBrowserCookie(name: string) {
    if (typeof document === 'undefined') return null;
    const prefix = `${name}=`;
    const part = document.cookie.split(';').map((item) => item.trim()).find((item) => item.startsWith(prefix));
    return part ? decodeURIComponent(part.slice(prefix.length)) : null;
}

export function attachCsrfHeader(headers: Headers, method?: string) {
    if (!unsafeMethod(method) || headers.has(CSRF_HEADER)) return;
    const token = readBrowserCookie(CSRF_COOKIE);
    if (token) headers.set(CSRF_HEADER, token);
}

export type ApiErrorCode =
    | 'bad_request'
    | 'unauthorized'
    | 'forbidden'
    | 'not_found'
    | 'conflict'
    | 'payload_too_large'
    | 'rate_limited'
    | 'bad_gateway'
    | 'service_unavailable'
    | 'internal_error'
    | 'request_failed'
    | string;

export type ApiErrorOptions = {
    code?: ApiErrorCode;
    requestId?: string;
    traceId?: string;
    details?: unknown;
}

// API Error
export class ApiError extends Error {
    public readonly code: ApiErrorCode;
    public readonly requestId?: string;
    public readonly traceId?: string;
    public readonly details?: unknown;

    constructor(
        public status: number,
        message: string,
        public body?: unknown,
        options: ApiErrorOptions = {},
    ) {
        super(message);
        this.name = 'ApiError';
        this.code = options.code ?? defaultErrorCode(status);
        this.requestId = options.requestId;
        this.traceId = options.traceId;
        this.details = options.details;
    }
}

export function localBearerFallbackEnabled() {
    return getRuntimeConfig().allowLocalBearer === true;
}

export function legacyLocalBearerToken() {
    if (typeof window === 'undefined' || !localBearerFallbackEnabled()) return null;
    return localStorage.getItem('token');
}

function defaultErrorCode(status: number): ApiErrorCode {
    switch (status) {
        case 400:
            return 'bad_request';
        case 401:
            return 'unauthorized';
        case 403:
            return 'forbidden';
        case 404:
            return 'not_found';
        case 409:
            return 'conflict';
        case 413:
            return 'payload_too_large';
        case 429:
            return 'rate_limited';
        case 502:
            return 'bad_gateway';
        case 503:
            return 'service_unavailable';
        default:
            return status >= 500 ? 'internal_error' : 'request_failed';
    }
}

function safeString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value : undefined;
}

function parseApiErrorBody(
    status: number,
    body: unknown,
    fallbackMessage: string,
    headers?: Headers,
): { message: string; options: ApiErrorOptions } {
    const headerRequestId = headers?.get('x-request-id') || undefined;
    const headerTraceId = headers?.get('x-trace-id') || undefined;

    if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        return {
            message: safeString(record.message) ?? safeString(record.error) ?? fallbackMessage,
            options: {
                code: safeString(record.code) ?? defaultErrorCode(status),
                requestId: safeString(record.request_id) ?? headerRequestId,
                traceId: safeString(record.trace_id) ?? headerTraceId,
                details: record.details ?? record.detail,
            },
        };
    }

    return {
        message: String(body || fallbackMessage),
        options: {
            code: defaultErrorCode(status),
            requestId: headerRequestId,
            traceId: headerTraceId,
        },
    };
}

export async function apiErrorFromResponse(response: Response, fallbackMessage: string) {
    const contentType = response.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
        ? await response.json().catch(() => ({ error: fallbackMessage }))
        : await response.text().catch(() => fallbackMessage);
    const parsed = parseApiErrorBody(response.status, body, fallbackMessage, response.headers);
    return new ApiError(response.status, parsed.message, body, parsed.options);
}

async function ensureOk(response: Response, fallbackMessage = 'Request failed') {
    if (!response.ok) {
        throw await apiErrorFromResponse(response, fallbackMessage);
    }
}

export async function fetchCsResponse(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit
): Promise<Response> {
    const headers = mergeHeaders(extraHeaders, options.headers);
    attachCsrfHeader(headers, options.method);
    return fetch(resolveCsApiUrl(endpoint), {
        ...options,
        credentials: 'same-origin',
        headers,
    });
}

// Same-origin BFF fetch. The browser sends the HttpOnly session cookie; callers
// must not attach bearer tokens here.
export async function fetchCsRaw(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit
): Promise<Response> {
    const response = await fetchCsResponse(endpoint, options, extraHeaders);
    await ensureOk(response);
    return response;
}

export async function fetchCsEventStream(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit
): Promise<Response> {
    return fetchCsRaw(endpoint, options, mergeHeaders({ Accept: 'text/event-stream' }, extraHeaders));
}

export async function fetchDirectRaw(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit,
    authMode: 'legacy-bearer' | 'none' = 'legacy-bearer'
): Promise<Response> {
    const token = authMode === 'legacy-bearer' ? legacyLocalBearerToken() : null;
    const headers = mergeHeaders(extraHeaders, options.headers);

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${resolveApiBase()}${endpoint}`, {
        ...options,
        headers,
    });

    await ensureOk(response);

    return response;
}

// Explicit direct backend fetch for legacy/SSE/public migration windows only.
export async function fetchRaw(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit
): Promise<Response> {
    return fetchDirectRaw(endpoint, options, extraHeaders, 'legacy-bearer');
}

export async function fetchCsApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const response = await fetchCsRaw(endpoint, options, {
        Accept: 'application/json',
        'Content-Type': 'application/json',
    });

    if (response.status === 204) {
        return {} as T;
    }

    return response.json();
}

// Helper function for JSON API calls
export async function fetchApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    return fetchCsApi<T>(endpoint, options);
}

export async function fetchPublicApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const response = await fetchDirectRaw(endpoint, options, {
        Accept: 'application/json',
        'Content-Type': 'application/json',
    }, 'none');

    if (response.status === 204) {
        return {} as T;
    }

    return response.json();
}

// Helper function for binary API calls
export async function fetchApiBlob(
    endpoint: string,
    options: RequestInit = {}
): Promise<{ blob: Blob; filename?: string; contentType?: string }> {
    const response = await fetchCsRaw(endpoint, options);

    const disposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = disposition.match(/filename="([^"]+)"/i);
    return {
        blob: await response.blob(),
        filename: filenameMatch?.[1],
        contentType: response.headers.get('Content-Type') || undefined,
    };
}
