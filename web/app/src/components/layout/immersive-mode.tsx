'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { TopNavbar } from './top-navbar'

// --- Context ---

interface ImmersiveContextValue {
    immersive: boolean
    toggleImmersive: () => void
    setImmersive: (v: boolean) => void
}

const ImmersiveContext = createContext<ImmersiveContextValue>({
    immersive: false,
    toggleImmersive: () => {},
    setImmersive: () => {},
})

export const useImmersive = () => useContext(ImmersiveContext)

// --- Provider ---

export function ImmersiveProvider({ children }: { children: React.ReactNode }) {
    const [immersive, setImmersive] = useState(false)

    const toggleImmersive = useCallback(() => setImmersive(v => !v), [])

    // Esc key exits immersive mode
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && immersive) setImmersive(false)
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [immersive])

    return (
        <ImmersiveContext.Provider value={{ immersive, toggleImmersive, setImmersive }}>
            {children}
        </ImmersiveContext.Provider>
    )
}

// --- Layout ---

// Pages that should use full-width layout (no max-w, reduced padding).
// Match by path segment, NOT substring: '/graph' must not match '/graph-templates'.
const FULL_WIDTH_PATTERNS = ['/files', '/graph-db']

export function ImmersiveLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname()
    const { immersive } = useImmersive()

    const isFullWidth = FULL_WIDTH_PATTERNS.some(
        (p) => pathname === p || pathname.startsWith(p + '/')
    )

    if (immersive) {
        // Immersive mode: no navbar, no padding, full viewport
        return (
            <div className="flex h-[100dvh] flex-col bg-background">
                {children}
            </div>
        )
    }

    return (
        <div className="flex h-[100dvh] flex-col bg-gray-50/50">
            <TopNavbar />
            <main className={
                isFullWidth
                    ? 'flex flex-1 flex-col overflow-hidden px-2 pb-2'
                    : 'mx-auto w-full max-w-[1440px] flex-1 min-h-0 overflow-auto px-5 py-6 sm:px-8 lg:px-10'
            }>
                {children}
            </main>
        </div>
    )
}
