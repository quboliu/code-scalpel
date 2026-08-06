'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/useAuthStore'
import { TopNavbar } from '@/components/layout/top-navbar'
import { ImmersiveProvider, ImmersiveLayout } from '@/components/layout/immersive-mode'
import { Cody } from '@/components/cody/Cody'
import { ModuleGate } from '@/platform/modules/module-gate'

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const router = useRouter()
    const { isAuthenticated, checkAuth } = useAuthStore()
    const [authResolved, setAuthResolved] = useState(false)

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
                <ModuleGate>{children}</ModuleGate>
                <Cody />
            </ImmersiveLayout>
        </ImmersiveProvider>
    )
}
