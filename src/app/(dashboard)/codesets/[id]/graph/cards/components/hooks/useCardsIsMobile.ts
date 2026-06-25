import { useEffect, useState } from 'react'

const DEFAULT_MOBILE_BREAKPOINT = 768

export function useCardsIsMobile(breakpoint = DEFAULT_MOBILE_BREAKPOINT): boolean {
    const query = `(max-width: ${breakpoint - 1}px)`
    const [isMobile, setIsMobile] = useState(() => {
        if (typeof window === 'undefined') return false
        if (typeof window.matchMedia !== 'function') return false
        return window.matchMedia(query).matches
    })

    useEffect(() => {
        if (typeof window.matchMedia !== 'function') return
        const mediaQuery = window.matchMedia(query)
        const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches)
        setIsMobile(mediaQuery.matches)
        mediaQuery.addEventListener('change', onChange)
        return () => mediaQuery.removeEventListener('change', onChange)
    }, [query])

    return isMobile
}
