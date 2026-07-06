import { fetchApi } from '../_client'
import type { AuthResponse, User } from '../types'

export const authApi = {
    register: (data: { email: string; password: string; display_name: string }) =>
        fetchApi<AuthResponse>('/auth/register', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    login: (data: { email: string; password: string }) =>
        fetchApi<AuthResponse>('/auth/login', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    me: () => fetchApi<User>('/auth/me'),
}
