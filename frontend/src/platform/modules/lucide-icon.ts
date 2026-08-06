import * as Icons from 'lucide-react'
import type { ComponentType } from 'react'

export type LucideIconComponent = ComponentType<{ className?: string }>

export function getLucideIcon(name?: string, fallback: LucideIconComponent = Icons.LayoutGrid): LucideIconComponent {
    if (!name) return fallback

    const pascal = name
        .split(/[-_ ]/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('')
    const Icon = (Icons as Record<string, unknown>)[pascal] as LucideIconComponent | undefined
    return Icon ?? fallback
}
