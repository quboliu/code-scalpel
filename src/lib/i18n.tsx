'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'

import enMessages from '../../messages/en.json'
import zhMessages from '../../messages/zh.json'
import {
    DEFAULT_LOCALE,
    LOCALE_COOKIE,
    isLocale,
    writeBrowserPreferenceCookie,
    type Locale,
} from '@/lib/preferences'

export type { Locale }

type TranslationVars = Record<string, string | number>
type MessageNode = string | { __self?: string; __items?: string[]; [key: string]: unknown }

type I18nContextValue = {
    locale: Locale
    setLocale: (locale: Locale) => void
    t: (key: string, vars?: TranslationVars) => string
    list: (key: string) => string[]
}

const I18nContext = createContext<I18nContextValue | null>(null)

const messageCatalog: Record<Locale, Record<string, unknown>> = {
    en: enMessages,
    zh: zhMessages,
}

function readMessageNode(locale: Locale, key: string): MessageNode | undefined {
    const root = messageCatalog[locale]
    let cursor: unknown = root

    for (const part of key.split('.')) {
        if (!cursor || typeof cursor !== 'object' || Array.isArray(cursor)) return undefined
        cursor = (cursor as Record<string, unknown>)[part]
    }

    if (!cursor) return undefined
    if (typeof cursor === 'string') return cursor
    if (Array.isArray(cursor)) return { __items: cursor.filter((item): item is string => typeof item === 'string') }
    if (typeof cursor === 'object') return cursor as MessageNode
    return undefined
}

function readMessage(locale: Locale, key: string): MessageNode | undefined {
    return readMessageNode(locale, key) ?? readMessageNode(DEFAULT_LOCALE, key)
}

function interpolate(template: string, vars?: TranslationVars) {
    if (!vars) return template
    return template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? `{${key}}`))
}

function stringValue(node: MessageNode | undefined, key: string, vars?: TranslationVars) {
    if (typeof node === 'string') return interpolate(node, vars)
    if (node && typeof node === 'object') {
        if (typeof node.__self === 'string') return interpolate(node.__self, vars)
        if (Array.isArray(node.__items)) return node.__items.map((item) => interpolate(item, vars)).join(', ')
    }
    return key
}

function listValue(node: MessageNode | undefined) {
    if (node && typeof node === 'object' && Array.isArray(node.__items)) {
        return node.__items
    }
    return []
}

export function I18nProvider({ children }: { children: ReactNode }) {
    const router = useRouter()
    const nextLocale = useLocale()
    const locale = isLocale(nextLocale) ? nextLocale : DEFAULT_LOCALE

    useEffect(() => {
        document.documentElement.lang = locale
        writeBrowserPreferenceCookie(LOCALE_COOKIE, locale)
        try {
            window.localStorage.removeItem('locale')
        } catch {
            // Ignore storage access failures in restricted browser contexts.
        }
    }, [locale])

    const setLocale = useCallback((nextLocale: Locale) => {
        writeBrowserPreferenceCookie(LOCALE_COOKIE, nextLocale)
        document.documentElement.lang = nextLocale
        router.refresh()
    }, [router])

    const value = useMemo<I18nContextValue>(() => ({
        locale,
        setLocale,
        t: (key, vars) => stringValue(readMessage(locale, key), key, vars),
        list: (key) => listValue(readMessage(locale, key)),
    }), [locale, setLocale])

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
    const ctx = useContext(I18nContext)
    if (!ctx) {
        throw new Error('useI18n must be used within I18nProvider')
    }
    return ctx
}
