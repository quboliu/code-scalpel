import { describe, expect, it } from 'vitest'

import { CARDS_LOCALE_OPTIONS, buildCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'
import { cardsMessagesByLocale, getCardsLocale } from './helpers/cardsLocale'

describe('Cards locale adapter', () => {
    it('builds function-valued locale entries from message templates', () => {
        const locale = getCardsLocale('en')

        expect(locale.diffSource.filesCount(1)).toBe('1 file')
        expect(locale.diffSource.filesCount(2)).toBe('2 files')
        expect(locale.warningBanner.fatalCount(1)).toBe('1 fatal issue')
        expect(locale.warningBanner.fatalCount(3)).toBe('3 fatal issues')
        expect(locale.layerLegend.layerCount(1)).toBe('1 layer')
        expect(locale.layerLegend.more(4)).toBe('+4 more')
    })

    it('preserves Russian plural forms from the legacy Cards locale', () => {
        const locale = getCardsLocale('ru')

        expect(locale.diffSource.filesCount(1)).toBe('1 файл')
        expect(locale.diffSource.filesCount(2)).toBe('2 файла')
        expect(locale.diffSource.filesCount(5)).toBe('5 файлов')
        expect(locale.diffSource.filesCount(11)).toBe('11 файлов')
        expect(locale.layerLegend.layerCount(21)).toBe('21 слой')
        expect(locale.layerLegend.more(4)).toBe('+4 ещё')
    })

    it('loads the Cards namespace for every global locale option', () => {
        for (const { code } of CARDS_LOCALE_OPTIONS) {
            const locale = buildCardsLocale(cardsMessagesByLocale[code])

            expect(locale.common.appName).toBeTruthy()
            expect(locale.helpPanel.workflow.length).toBeGreaterThan(0)
            expect(locale.onboarding.length).toBeGreaterThan(0)
            expect(locale.warningBanner.droppedCount(2)).not.toContain('{count}')
        }
    })
})
