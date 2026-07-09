'use client'

import { useEffect } from 'react'

function labels() {
    if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
        return {
            title: '应用渲染失败',
            description: '请刷新页面重新进入。若问题持续，请记录当前操作路径。',
            retry: '刷新页面',
        }
    }
    return {
        title: 'Application render failed',
        description: 'Reload the page and enter again. If the issue persists, keep the current workflow for diagnosis.',
        retry: 'Reload',
    }
}

export default function GlobalError({
    error,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    const text = labels()

    useEffect(() => {
        console.error('[global-error]', error)
    }, [error])

    return (
        <html>
            <body>
                <main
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
                    <section style={{ maxWidth: 440, textAlign: 'center' }}>
                        <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.3 }}>{text.title}</h1>
                        <p style={{ margin: '12px 0 0', color: '#4b5563', fontSize: 14, lineHeight: 1.7 }}>{text.description}</p>
                        {error.digest ? (
                            <p style={{ margin: '12px 0 0', color: '#6b7280', fontFamily: 'monospace', fontSize: 12 }}>{error.digest}</p>
                        ) : null}
                        <button
                            type="button"
                            data-testid="global-route-error-reload"
                            onClick={() => window.location.reload()}
                            style={{
                                marginTop: 20,
                                height: 36,
                                borderRadius: 6,
                                border: '1px solid #d1d5db',
                                background: '#ffffff',
                                padding: '0 14px',
                                fontSize: 14,
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            {text.retry}
                        </button>
                    </section>
                </main>
            </body>
        </html>
    )
}
