import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api, type User } from '@/lib/api'
import { SESSION_MAX_AGE, TOKEN_COOKIE } from '@/lib/authConstants'

interface AuthState {
    user: User | null;
    token: string | null;
    isLoading: boolean;
    isAuthenticated: boolean;

    // Actions
    login: (email: string, password: string) => Promise<void>;
    register: (email: string, password: string, displayName: string) => Promise<void>;
    logout: () => void;
    checkAuth: () => Promise<void>;
}

function persistSessionToken(token: string) {
    localStorage.setItem('token', token);
    document.cookie = `${TOKEN_COOKIE}=${token}; path=/; max-age=${SESSION_MAX_AGE}; samesite=lax`;
}

function clearSessionToken() {
    localStorage.removeItem('token');
    document.cookie = `${TOKEN_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            user: null,
            token: null,
            isLoading: false,
            isAuthenticated: false,

            login: async (email: string, password: string) => {
                set({ isLoading: true });
                try {
                    const response = await api.auth.login({ email, password });
                    persistSessionToken(response.token);
                    set({
                        user: response.user,
                        token: response.token,
                        isAuthenticated: true,
                        isLoading: false,
                    });
                } catch (error) {
                    set({ isLoading: false });
                    throw error;
                }
            },

            register: async (email: string, password: string, displayName: string) => {
                set({ isLoading: true });
                try {
                    const response = await api.auth.register({
                        email,
                        password,
                        display_name: displayName,
                    });
                    persistSessionToken(response.token);
                    set({
                        user: response.user,
                        token: response.token,
                        isAuthenticated: true,
                        isLoading: false,
                    });
                } catch (error) {
                    set({ isLoading: false });
                    throw error;
                }
            },

            logout: () => {
                clearSessionToken();
                set({
                    user: null,
                    token: null,
                    isAuthenticated: false,
                });
            },

            checkAuth: async () => {
                const token = localStorage.getItem('token');
                if (!token) {
                    clearSessionToken();
                    set({ isAuthenticated: false, user: null, token: null });
                    return;
                }

                try {
                    const user = await api.auth.me();
                    persistSessionToken(token);
                    set({
                        user,
                        token,
                        isAuthenticated: true,
                    });
                } catch {
                    clearSessionToken();
                    set({
                        user: null,
                        token: null,
                        isAuthenticated: false,
                    });
                }
            },
        }),
        {
            name: 'auth-storage',
            partialize: (state) => ({ token: state.token }),
        }
    )
)
