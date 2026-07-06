'use client'

import { useI18n } from '@/lib/i18n'

// Bridge into the global next-intl-backed i18n system for the `cards` translation
// namespace (see messages/en.json / messages/zh.json -> "cards"). New cards code should
// prefer this over the standalone `lib/locales.ts` locale objects. The legacy locale
// objects remain in place for existing consumers and for the ja/ko/ru/zh-TW locales,
// which are not yet supported by the global next-intl configuration.
export function useCardsI18n() {
    const { t } = useI18n()
    return {
        t: (key: string, vars?: Record<string, string>) => t(`cards.${key}`, vars),
    }
}
