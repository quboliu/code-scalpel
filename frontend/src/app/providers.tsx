'use client'

import {
    QueryClient,
    QueryClientProvider,
    QueryCache,
    MutationCache,
} from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Toaster } from 'sonner'
import { I18nProvider } from '@/lib/i18n'
import { ParadigmPeekProvider } from '@/components/paradigms/ParadigmPeekDrawer'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ApiError } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'

// 全局会话失效处理：任意 query/mutation 命中 401（token 过期/失效）时统一登出。
// 登出置 isAuthenticated=false，DashboardLayout 订阅该状态会重渲染并 router.push('/login')，
// 复用现有跳转逻辑。只认 401（会话失效）——403（已登录但无权）不应登出。
// 修复点：此前仅挂载时 checkAuth 处理 401，会话中途过期的 401 无全局拦截 → 页面悬挂。
// 导出仅为单测（会话失效分支覆盖）；运行时行为不变。
export function handleSessionExpiry(error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
        // 已登出则不重复触发（避免登录页探测请求反复 logout）。
        if (useAuthStore.getState().isAuthenticated) {
            useAuthStore.getState().logout()
        }
    }
}

export function Providers({ children }: { children: ReactNode }) {
    const [queryClient] = useState(
        () =>
            new QueryClient({
                queryCache: new QueryCache({ onError: handleSessionExpiry }),
                mutationCache: new MutationCache({ onError: handleSessionExpiry }),
                defaultOptions: {
                    queries: {
                        staleTime: 60 * 1000,
                        // 401 不重试（会话已失效，重试只浪费 + 延迟登出）；
                        // 429 不重试（限流桶已空，立刻重试必然再吃一个 429，由下一轮轮询自然恢复）；
                        // 其余沿用 retry 1 次。
                        retry: (failureCount, error) => {
                            if (error instanceof ApiError && (error.status === 401 || error.status === 429)) {
                                return false
                            }
                            return failureCount < 1
                        },
                    },
                },
            })
    )

    return (
        <QueryClientProvider client={queryClient}>
            <I18nProvider>
                <TooltipProvider>
                    <ParadigmPeekProvider>{children}</ParadigmPeekProvider>
                    <Toaster position="bottom-right" richColors />
                </TooltipProvider>
            </I18nProvider>
        </QueryClientProvider>
    )
}
