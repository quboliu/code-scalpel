/**
 * Cards i18n bridge — builds a CardsLocale object from the global next-intl
 * messages (messages/{locale}.json → "cards" namespace).
 *
 * Consumers continue to receive `locale: CardsLocale` as a prop and access
 * translations via `locale.section.key`. This module is the single adapter
 * between the global i18n system and the Cards prop-drill contract.
 */

import type enMessages from '../../../../../../../../messages/en.json'

export type CardsLocaleCode = 'zh' | 'en' | 'ja' | 'ko' | 'ru' | 'zh-TW'
export type CardsLocaleMessages = typeof enMessages.cards

type CountFormatter = (count: number) => string

type WithFormatter<T, K extends keyof T> = Omit<T, K> & {
    [P in K]: CountFormatter
}

type CardsLocaleBuildable = Omit<CardsLocaleMessages, 'diffSource' | 'warningBanner' | 'layerLegend'> & {
    diffSource: Omit<CardsLocaleMessages['diffSource'], 'filesCount'> & {
        filesCount: string | CountFormatter
    }
    warningBanner: Omit<CardsLocaleMessages['warningBanner'], 'fatalCount' | 'droppedCount' | 'autoCorrectedCount'> & {
        fatalCount: string | CountFormatter
        droppedCount: string | CountFormatter
        autoCorrectedCount: string | CountFormatter
    }
    layerLegend: Omit<CardsLocaleMessages['layerLegend'], 'layerCount' | 'more'> & {
        layerCount: string | CountFormatter
        more: string | CountFormatter
    }
}

export type CardsLocale = Omit<CardsLocaleMessages, 'diffSource' | 'warningBanner' | 'layerLegend'> & {
    diffSource: WithFormatter<CardsLocaleMessages['diffSource'], 'filesCount'>
    warningBanner: WithFormatter<
        CardsLocaleMessages['warningBanner'],
        'fatalCount' | 'droppedCount' | 'autoCorrectedCount'
    >
    layerLegend: WithFormatter<CardsLocaleMessages['layerLegend'], 'layerCount' | 'more'>
}

function tpl(template: string, count: number): string {
    const forms = template.split('|')
    const form = forms.length === 3
        ? forms[russianPluralFormIndex(count)]
        : forms.length === 2
            ? forms[count === 1 ? 0 : 1]
            : template
    return form.replace('{count}', String(count))
}

function russianPluralFormIndex(count: number): 0 | 1 | 2 {
    const mod10 = Math.abs(count) % 10
    const mod100 = Math.abs(count) % 100
    if (mod100 >= 11 && mod100 <= 14) return 2
    if (mod10 === 1) return 0
    if (mod10 >= 2 && mod10 <= 4) return 1
    return 2
}

/**
 * Build a CardsLocale from the raw `cards` section of a global messages JSON
 * file (obtained via `useMessages()` in the consuming component).
 *
 * The 6 function-valued keys (filesCount, fatalCount, droppedCount,
 * autoCorrectedCount, layerCount, more) are stored as `{count}` template
 * strings in the JSON and wrapped into functions here.
 */
export function buildCardsLocale(raw: CardsLocaleMessages): CardsLocale {
    const locale = structuredClone(raw) as CardsLocaleBuildable

    const ds = locale.diffSource
    if (typeof ds.filesCount === 'string') {
        const t = ds.filesCount
        ds.filesCount = (count: number) => tpl(t, count)
    }

    const wb = locale.warningBanner
    for (const key of ['fatalCount', 'droppedCount', 'autoCorrectedCount'] as const) {
        if (typeof wb[key] === 'string') {
            const t = wb[key]
            wb[key] = (count: number) => tpl(t, count)
        }
    }

    const ll = locale.layerLegend
    for (const key of ['layerCount', 'more'] as const) {
        if (typeof ll[key] === 'string') {
            const t = ll[key]
            ll[key] = (count: number) => tpl(t, count)
        }
    }

    return locale as CardsLocale
}

export const CARDS_LOCALE_OPTIONS: { code: CardsLocaleCode; label: string }[] = [
    { code: 'zh', label: '中文' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'ru', label: 'Русский' },
    { code: 'zh-TW', label: '繁體中文' },
]
