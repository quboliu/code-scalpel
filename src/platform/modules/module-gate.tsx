'use client'

import { usePathname } from 'next/navigation'
import { DisabledModuleNotice } from './disabled-module-notice'
import { getModuleForPath, isModulePathEnabled } from './registry'

export function ModuleGate({ children }: { children: React.ReactNode }) {
    const pathname = usePathname()
    const manifest = getModuleForPath(pathname)

    if (!manifest || isModulePathEnabled(pathname)) {
        return <>{children}</>
    }

    return <DisabledModuleNotice labelKey={manifest.labelKey} />
}
