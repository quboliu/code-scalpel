import { ApiError, fetchCsApi } from '../_client'
import type { AuthResponse, User } from '../types'

export type SessionAuthResponse = Omit<AuthResponse, 'token'> & { token: null }

async function fetchSessionAuth<T>(endpoint: string, body?: unknown): Promise<T> {
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: 'no-store',
    })
    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new ApiError(response.status, error.error || error.message || 'Request failed', error)
    }
    return response.json()
}

export const authApi = {
    register: (data: { email: string; password: string; display_name: string }) =>
        fetchSessionAuth<SessionAuthResponse>('/api/auth/register', data),

    login: (data: { email: string; password: string }) =>
        fetchSessionAuth<SessionAuthResponse>('/api/auth/login', data),

    me: () => fetchCsApi<User>('/auth/me'),

    logout: () => fetchSessionAuth<{ ok: true }>('/api/auth/logout'),
}
