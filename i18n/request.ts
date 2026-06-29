import { getRequestConfig } from 'next-intl/server'
import { cookies, headers } from 'next/headers'

import {
    DEFAULT_LOCALE,
    LOCALE_COOKIE,
    LOCALES,
    resolveLocalePreference,
    type Locale,
} from '../src/lib/preferences'

/* Cookie-based locale, aligned with v2: no locale URL prefix. The cs_lang
   cookie wins; first visit falls back to Accept-Language (zh-* -> zh, else en). */

export { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES, type Locale }

export function resolveLocale(): Locale {
    return resolveLocalePreference(
        cookies().get(LOCALE_COOKIE)?.value,
        headers().get('accept-language'),
    )
}

export default getRequestConfig(async () => {
    const locale = resolveLocale()
    return {
        locale,
        messages: (await import(`../messages/${locale}.json`)).default,
    }
})
