'use client'

import { useMemo } from 'react'
import { createAvatar } from '@dicebear/core'
import { adventurer, bottts, funEmoji, notionists, shapes, thumbs } from '@dicebear/collection'
import { avatarInitial, letterColor, type AvatarStyle } from '@/lib/avatar'

const DICEBEAR = {
    bottts,
    'fun-emoji': funEmoji,
    adventurer,
    notionists,
    thumbs,
    shapes,
} as const

export function Avatar({
    email,
    name,
    style,
    size = 28,
    className = '',
}: {
    email: string
    name?: string
    style: AvatarStyle
    size?: number
    className?: string
}) {
    const uri = useMemo(() => {
        if (style === 'letter') return null
        const collection = (DICEBEAR[style as keyof typeof DICEBEAR] ?? notionists) as unknown as Parameters<typeof createAvatar>[0]
        return createAvatar(collection, { seed: email }).toDataUri()
    }, [style, email])

    if (style === 'letter') {
        return (
            <span
                className={`inline-flex flex-none items-center justify-center rounded-full font-medium text-white ${className}`}
                style={{ width: size, height: size, backgroundColor: letterColor(email), fontSize: Math.round(size * 0.45) }}
                aria-hidden="true"
            >
                {avatarInitial(name, email)}
            </span>
        )
    }

    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={uri!}
            alt=""
            width={size}
            height={size}
            className={`flex-none rounded-full bg-gray-100 dark:bg-gray-800 ${className}`}
            aria-hidden="true"
        />
    )
}
