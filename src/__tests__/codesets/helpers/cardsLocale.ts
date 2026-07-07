import enMessages from '../../../../messages/en.json'
import jaMessages from '../../../../messages/ja.json'
import koMessages from '../../../../messages/ko.json'
import ruMessages from '../../../../messages/ru.json'
import zhTWMessages from '../../../../messages/zh-TW.json'
import zhMessages from '../../../../messages/zh.json'

import {
    buildCardsLocale,
    type CardsLocale,
    type CardsLocaleCode,
    type CardsLocaleMessages,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

export type { CardsLocale, CardsLocaleCode }

export const cardsMessagesByLocale: Record<CardsLocaleCode, CardsLocaleMessages> = {
    en: enMessages.cards,
    zh: zhMessages.cards,
    ja: jaMessages.cards,
    ko: koMessages.cards,
    ru: ruMessages.cards,
    'zh-TW': zhTWMessages.cards,
}

export function getCardsLocale(code: CardsLocaleCode): CardsLocale {
    return buildCardsLocale(cardsMessagesByLocale[code])
}
