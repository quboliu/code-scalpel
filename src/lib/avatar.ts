export type AvatarStyle = 'bottts' | 'letter' | 'fun-emoji' | 'adventurer' | 'notionists' | 'thumbs' | 'shapes'

export const DEFAULT_AVATAR_STYLE: AvatarStyle = 'notionists'

export const AVATAR_STYLES: { id: AvatarStyle; labelKey: string }[] = [
    { id: 'bottts', labelKey: 'account.styles.bottts' },
    { id: 'letter', labelKey: 'account.styles.letter' },
    { id: 'fun-emoji', labelKey: 'account.styles.fun-emoji' },
    { id: 'adventurer', labelKey: 'account.styles.adventurer' },
    { id: 'notionists', labelKey: 'account.styles.notionists' },
    { id: 'thumbs', labelKey: 'account.styles.thumbs' },
    { id: 'shapes', labelKey: 'account.styles.shapes' },
]

export const AVATAR_CHANGED_EVENT = 'cs-avatar-changed'

function storageKey(email: string): string {
    return `cs_avatar:${email}`
}

export function getAvatarStyle(email: string): AvatarStyle {
    if (typeof window === 'undefined') return DEFAULT_AVATAR_STYLE
    const value = window.localStorage.getItem(storageKey(email)) as AvatarStyle | null
    return value && AVATAR_STYLES.some((style) => style.id === value) ? value : DEFAULT_AVATAR_STYLE
}

export function setAvatarStyle(email: string, style: AvatarStyle): void {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(storageKey(email), style)
    window.dispatchEvent(new Event(AVATAR_CHANGED_EVENT))
}

const LETTER_COLORS = [
    '#4285f4',
    '#0f9d58',
    '#7b1fa2',
    '#e8710a',
    '#d93025',
    '#1a73e8',
    '#188038',
    '#9334e6',
    '#c5221f',
    '#12805c',
    '#a142f4',
    '#e37400',
    '#1967d2',
    '#b06000',
    '#3c4043',
]

export function letterColor(seed: string): string {
    let hash = 0
    for (let index = 0; index < seed.length; index += 1) {
        hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
    }
    return LETTER_COLORS[hash % LETTER_COLORS.length]
}

export function avatarInitial(name: string | undefined, email: string): string {
    const value = (name || email || '?').trim()
    return value ? value[0].toUpperCase() : '?'
}
