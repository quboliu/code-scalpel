'use client'

// 根级 global-error 是根布局崩溃时的自包含最后防线。
// 它必须自带 <html><body>、只用 inline style，不依赖 Tailwind、next-intl、provider 或共享组件，
// 也绝不读写或清除 localStorage、sessionStorage、indexedDB、cookie 等浏览器存储。

import { useEffect, useState } from 'react'

export const globalErrorActions = {
    reload: () => window.location.reload(),
}

type Labels = {
    lang: 'en' | 'zh-CN'
    title: string
    description: string
    retry: string
    reload: string
    digestLabel: string
    digestHint: string
    copy: string
    copied: string
}

function labels(): Labels {
    if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
        return {
            lang: 'zh-CN',
            title: '应用渲染失败',
            description: '页面渲染时发生错误。你可以重试或刷新页面；若问题持续，请复制错误摘要并反馈。',
            retry: '重试',
            reload: '刷新页面',
            digestLabel: '错误摘要',
            digestHint: '复制该摘要并在反馈时附上，有助于定位问题。',
            copy: '复制摘要',
            copied: '已复制',
        }
    }

    return {
        lang: 'en',
        title: 'Application render failed',
        description: 'Something went wrong while rendering. Try again or reload the page; if the issue persists, copy the error digest and report it.',
        retry: 'Try again',
        reload: 'Reload page',
        digestLabel: 'Error digest',
        digestHint: 'Copy this digest and include it in your report to help us diagnose the issue.',
        copy: 'Copy digest',
        copied: 'Copied',
    }
}

async function copyDigest(digest: string): Promise<boolean> {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(digest)
            return true
        }
    } catch {
        // Clipboard 被拒绝时继续走自包含的旧浏览器回退。
    }

    const textarea = document.createElement('textarea')
    textarea.value = digest
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    textarea.style.top = '0'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)

    try {
        textarea.select()
        return document.execCommand('copy')
    } catch {
        return false
    } finally {
        textarea.remove()
    }
}

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    const text = labels()
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        console.error('[global-error]', error)
        setCopied(false)
    }, [error])

    const handleCopy = () => {
        if (!error.digest) return

        void copyDigest(error.digest).then((didCopy) => {
            if (didCopy) setCopied(true)
        })
    }

    return (
        <html lang={text.lang}>
            <body>
                <main
                    role="alert"
                    data-testid="global-route-error"
                    style={{
                        minHeight: '100vh',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 24,
                        fontFamily: 'Inter, system-ui, sans-serif',
                        background: '#ffffff',
                        color: '#111827',
                    }}
                >
                    <section style={{ width: '100%', maxWidth: 440, textAlign: 'center' }}>
                        <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.3 }}>{text.title}</h1>
                        <p style={{ margin: '12px 0 0', color: '#4b5563', fontSize: 14, lineHeight: 1.7 }}>
                            {text.description}
                        </p>
                        {error.digest ? (
                            <div style={{ marginTop: 16 }}>
                                <p style={{ margin: 0, color: '#374151', fontSize: 12, fontWeight: 600 }}>
                                    {text.digestLabel}
                                </p>
                                <p style={{ margin: '4px 0 0', color: '#6b7280', fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all' }}>
                                    {error.digest}
                                </p>
                                <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: 12, lineHeight: 1.6 }}>
                                    {text.digestHint}
                                </p>
                                <button
                                    type="button"
                                    data-testid="global-route-error-copy"
                                    onClick={handleCopy}
                                    style={{
                                        marginTop: 8,
                                        minHeight: 44,
                                        borderRadius: 6,
                                        border: '1px solid #d1d5db',
                                        background: '#ffffff',
                                        color: '#111827',
                                        padding: '0 14px',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {copied ? text.copied : text.copy}
                                </button>
                            </div>
                        ) : null}
                        <div style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
                            <button
                                type="button"
                                data-testid="global-route-error-retry"
                                autoFocus
                                onClick={() => reset()}
                                style={{
                                    minHeight: 44,
                                    borderRadius: 6,
                                    border: '1px solid #111827',
                                    background: '#111827',
                                    color: '#ffffff',
                                    padding: '0 18px',
                                    fontSize: 14,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {text.retry}
                            </button>
                            <button
                                type="button"
                                data-testid="global-route-error-reload"
                                onClick={() => globalErrorActions.reload()}
                                style={{
                                    minHeight: 44,
                                    borderRadius: 6,
                                    border: '1px solid #d1d5db',
                                    background: '#ffffff',
                                    color: '#111827',
                                    padding: '0 18px',
                                    fontSize: 14,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {text.reload}
                            </button>
                        </div>
                    </section>
                </main>
            </body>
        </html>
    )
}
