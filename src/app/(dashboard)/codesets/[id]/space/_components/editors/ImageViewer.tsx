'use client'

import { useEffect, useMemo, useState } from 'react'
import DOMPurify from 'dompurify'

interface Props {
    fileKind: 'image' | 'svg'
    mimeType?: string
    extension?: string
    content: string
    name: string
}

export function ImageViewer({ fileKind, mimeType, extension, content, name }: Props) {
    // SSR ↔ client hydration safety. DOMPurify only exists in the browser.
    // If we sanitise during render directly, SSR emits '' while the very
    // first client render emits sanitised SVG → hydration mismatch warning.
    // The `mounted` flag keeps SSR and first client render in lockstep
    // (both empty) and the real SVG only appears after the post-mount effect.
    const [mounted, setMounted] = useState(false)
    useEffect(() => {
        setMounted(true)
    }, [])

    const safeSvg = useMemo(() => {
        if (!mounted) return ''
        return DOMPurify.sanitize(content, {
            USE_PROFILES: { svg: true, svgFilters: true },
        })
    }, [mounted, content])

    if (fileKind === 'svg') {
        return (
            <div
                className="relative h-full w-full overflow-hidden"
                style={{
                    backgroundImage:
                        'linear-gradient(45deg, rgba(120,120,120,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(120,120,120,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(120,120,120,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(120,120,120,0.18) 75%)',
                    backgroundSize: '16px 16px',
                    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
            >
                {mounted ? (
                    <div
                        className="flex h-full w-full items-center justify-center"
                        // eslint-disable-next-line react/no-danger
                        dangerouslySetInnerHTML={{ __html: safeSvg }}
                    />
                ) : null}
            </div>
        )
    }

    const lowerExt = (extension ?? '').toLowerCase()
    const mime = mimeType || (lowerExt === '.png' ? 'image/png' : 'image/jpeg')
    return (
        <div
            className="relative h-full w-full overflow-hidden"
            style={{
                backgroundImage:
                    'linear-gradient(45deg, rgba(120,120,120,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(120,120,120,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(120,120,120,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(120,120,120,0.18) 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
            }}
        >
            <div className="flex h-full w-full items-center justify-center">
                <img
                    src={`data:${mime};base64,${content}`}
                    alt={name}
                    className="max-h-full max-w-full object-contain"
                />
            </div>
        </div>
    )
}
