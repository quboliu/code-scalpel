'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuthStore } from '@/stores/useAuthStore'
import { TopNavbar } from '@/components/layout/top-navbar'
import { ImmersiveProvider, ImmersiveLayout } from '@/components/layout/immersive-mode'
import { AdvisorWidget } from '@/components/advisor/advisor-widget'
import { useAdvisorStore } from '@/stores/useAdvisorStore'

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const router = useRouter()
    const pathname = usePathname()
    const { isAuthenticated, checkAuth } = useAuthStore()
    const setAdvisorMode = useAdvisorStore((s) => s.setMode)
    const [authResolved, setAuthResolved] = useState(false)

    // Set advisor mode based on current route
    useEffect(() => {
        // The advisor fullscreen page sets its own mode
        // For all other pages, set to widget mode
        if (pathname !== '/assistant') {
            setAdvisorMode('widget')
        }
    }, [pathname, setAdvisorMode])

    useEffect(() => {
        let active = true

        void (async () => {
            try {
                await checkAuth()
            } finally {
                if (active) {
                    setAuthResolved(true)
                }
            }
        })()

        return () => {
            active = false
        }
    }, [checkAuth])

    useEffect(() => {
        if (authResolved && !isAuthenticated) {
            router.push('/login')
        }
    }, [authResolved, isAuthenticated, router])

    if (!authResolved || !isAuthenticated) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-background">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
        )
    }

    return (
        <ImmersiveProvider>
            <ImmersiveLayout>
                {children}
                <AdvisorWidget />
            </ImmersiveLayout>
        </ImmersiveProvider>
    )
}
