import { create } from 'zustand'
import { api, type User } from '@/lib/api'

interface AuthState {
    user: User | null;
    token: string | null;
    isLoading: boolean;
    isAuthenticated: boolean;

    // Actions
    login: (identifier: string, password: string) => Promise<void>;
    register: (email: string, password: string, displayName: string) => Promise<void>;
    logout: () => Promise<void>;
    logoutAll: () => Promise<void>;
    checkAuth: () => Promise<void>;
}

function clearLegacyClientToken() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('token');
    localStorage.removeItem('auth-storage');
}

export const useAuthStore = create<AuthState>()(
    (set) => ({
        user: null,
        token: null,
        isLoading: false,
        isAuthenticated: false,

        login: async (identifier: string, password: string) => {
            set({ isLoading: true });
            try {
                const name = identifier.trim();
                const credentials = name.includes('@') ? { email: name, password } : { username: name, password };
                const response = await api.auth.login(credentials);
                clearLegacyClientToken();
                set({
                    user: response.user,
                    token: null,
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
                clearLegacyClientToken();
                set({
                    user: response.user,
                    token: null,
                    isAuthenticated: true,
                    isLoading: false,
                });
            } catch (error) {
                set({ isLoading: false });
                throw error;
            }
        },

        logout: async () => {
            try {
                await api.auth.logout();
            } catch {
                // Local logout must still complete if the BFF route is temporarily unreachable.
            }
            clearLegacyClientToken();
            set({
                user: null,
                token: null,
                isAuthenticated: false,
            });
        },

        logoutAll: async () => {
            try {
                await api.auth.logoutAll();
            } catch {
                // Local logout must still complete if the BFF route is temporarily unreachable.
            }
            clearLegacyClientToken();
            set({
                user: null,
                token: null,
                isAuthenticated: false,
            });
        },

        checkAuth: async () => {
            try {
                const user = await api.auth.me();
                clearLegacyClientToken();
                set({
                    user,
                    token: null,
                    isAuthenticated: true,
                });
            } catch {
                clearLegacyClientToken();
                set({
                    user: null,
                    token: null,
                    isAuthenticated: false,
                });
            }
        },
    })
)
