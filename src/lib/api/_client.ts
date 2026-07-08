import { getRuntimeConfig } from '@/lib/runtime-config';
import { parseSseStream } from '@/lib/sse';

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

// API Error
export class ApiError extends Error {
    constructor(public status: number, message: string, public body?: unknown) {
        super(message);
        this.name = 'ApiError';
    }
}

export function localBearerFallbackEnabled() {
    return getRuntimeConfig().allowLocalBearer === true;
}

export function legacyLocalBearerToken() {
    if (typeof window === 'undefined' || !localBearerFallbackEnabled()) return null;
    return localStorage.getItem('token');
}

// Shared fetch with auth injection and error handling
export async function fetchRaw(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit
): Promise<Response> {
    const token = legacyLocalBearerToken();

    const headers: HeadersInit = {
        ...extraHeaders,
        ...options.headers,
    };

    if (token) {
        (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${resolveApiBase()}${endpoint}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new ApiError(response.status, error.error || error.message || 'Request failed', error);
    }

    return response;
}

// Same-origin BFF fetch. The browser sends the HttpOnly session cookie; callers
// must not attach bearer tokens here.
export async function fetchCsApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const response = await fetch(`/api/cs${endpoint}`, {
        ...options,
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new ApiError(response.status, error.error || error.message || 'Request failed', error);
    }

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
    const response = await fetchRaw(endpoint, options, { 'Content-Type': 'application/json' });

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
    const response = await fetchRaw(endpoint, options);

    const disposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = disposition.match(/filename="([^"]+)"/i);
    return {
        blob: await response.blob(),
        filename: filenameMatch?.[1],
        contentType: response.headers.get('Content-Type') || undefined,
    };
}
