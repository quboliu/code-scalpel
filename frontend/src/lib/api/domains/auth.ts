import { apiErrorFromResponse, attachCsrfHeader, fetchCsApi } from '../_client'
import type { AuthResponse, AuthSession, User } from '../types'

export type SessionAuthResponse = Omit<AuthResponse, 'token'> & { token: null }

async function fetchSessionAuth<T>(endpoint: string, body?: unknown): Promise<T> {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    attachCsrfHeader(headers, 'POST')
    const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: 'no-store',
    })
    if (!response.ok) {
        throw await apiErrorFromResponse(response, 'Request failed')
    }
    return response.json()
}

export const authApi = {
    register: (data: { email: string; password: string; display_name: string }) =>
        fetchSessionAuth<SessionAuthResponse>('/api/auth/register', data),

    login: (data: ({ email: string } | { username: string }) & { password: string }) =>
        fetchSessionAuth<SessionAuthResponse>('/api/auth/login', data),

    me: () => fetchCsApi<User>('/auth/me'),

    logout: () => fetchSessionAuth<{ ok: true }>('/api/auth/logout'),

    logoutAll: () => fetchSessionAuth<{ ok: true }>('/api/auth/logout-all'),

    refresh: () => fetchSessionAuth<SessionAuthResponse>('/api/auth/refresh'),

    sessions: () => fetchCsApi<{ sessions: AuthSession[] }>('/auth/sessions'),
}
