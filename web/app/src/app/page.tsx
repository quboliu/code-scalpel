'use client'

import { useEffect } from 'react'
import { Cody } from '@/components/cody/Cody'
import AnatomySection from '@/components/home/anatomy/AnatomySection'
import { useAuthStore } from '@/stores/useAuthStore'

export default function HomePage() {
    const { checkAuth } = useAuthStore()

    useEffect(() => {
        void checkAuth()
    }, [checkAuth])

    return (
        <main className="min-h-screen bg-white text-[#0a0a0a]">
            <AnatomySection />
            <Cody />
        </main>
    )
}
