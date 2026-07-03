'use client'

import { useTranslations } from 'next-intl'

export function useEnumLabel() {
    const t = useTranslations('enums')

    return (group: string, value: string | null | undefined, fallback?: string): string => {
        if (value == null || value === '') return fallback ?? ''
        const key = `${group}.${value}`
        return t.has(key) ? t(key) : (fallback ?? value)
    }
}
