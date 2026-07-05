export interface CsRuntimeConfig {
    apiUrl?: string
    hocuspocusUrl?: string
}

declare global {
    interface Window {
        __CS_RUNTIME_CONFIG__?: CsRuntimeConfig
    }
}

export function getRuntimeConfig(): CsRuntimeConfig {
    if (typeof window !== 'undefined') {
        return window.__CS_RUNTIME_CONFIG__ ?? {}
    }

    return {
        apiUrl: process.env.CS_API_URL,
        hocuspocusUrl: process.env.CS_HOCUSPOCUS_URL,
    }
}
