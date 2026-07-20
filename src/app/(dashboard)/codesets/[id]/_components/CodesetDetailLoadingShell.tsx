'use client'

import { useI18n } from '@/lib/i18n'

const OUTLINE_LINES = ['w-3/4', 'w-1/2', 'w-2/3', 'w-1/2', 'w-3/5', 'w-2/5']
const PARAGRAPH_LINES = ['w-full', 'w-full', 'w-11/12', 'w-full', 'w-4/5', 'w-full', 'w-3/5']
const SOURCE_ROWS = ['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5', 'w-3/4', 'w-1/2', 'w-3/5']

// 与 ProfileCardReader 成品格局同构的加载壳：lg 下 260px outline /
// minmax(0,1fr) 文章 / 320px source files，<lg 只显示中央文章列。
export function CodesetDetailLoadingShell() {
    const { t } = useI18n()

    return (
        <div
            className="h-full min-h-0"
            data-testid="codeset-detail-loading"
            role="status"
            aria-busy="true"
            aria-label={t('projectOverview.loadingAriaLabel')}
        >
            <div
                aria-hidden="true"
                className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] overflow-hidden border-t border-gray-100 bg-white lg:grid-cols-[260px_minmax(0,1fr)_320px]"
            >
                <aside className="hidden min-h-0 border-r border-gray-100 bg-white lg:flex lg:flex-col">
                    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-gray-100 px-3">
                        <div className="h-4 w-4 rounded bg-gray-100 motion-safe:animate-pulse" />
                        <div className="h-3 w-20 rounded bg-gray-100 motion-safe:animate-pulse" />
                    </div>
                    <div className="min-h-0 flex-1 space-y-3 overflow-hidden px-4 py-4">
                        {OUTLINE_LINES.map((width, index) => (
                            <div
                                key={index}
                                className={`h-3 rounded bg-gray-100 motion-safe:animate-pulse ${width} ${index % 2 === 1 ? 'ml-3' : ''}`}
                            />
                        ))}
                    </div>
                </aside>

                <section className="flex min-h-0 min-w-0 flex-col bg-white">
                    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-gray-100 px-4">
                        <div className="h-4 w-4 rounded bg-gray-100 motion-safe:animate-pulse" />
                        <div className="h-3 w-40 rounded bg-gray-100 motion-safe:animate-pulse" />
                        <div className="ml-auto flex items-center gap-2">
                            <div className="h-6 w-6 rounded bg-gray-100 motion-safe:animate-pulse" />
                            <div className="h-6 w-6 rounded bg-gray-100 motion-safe:animate-pulse" />
                            <div className="h-6 w-6 rounded bg-gray-100 motion-safe:animate-pulse" />
                        </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-hidden">
                        <div className="mx-auto max-w-[820px] px-6 py-8">
                            <div className="h-7 w-2/3 rounded bg-gray-100 motion-safe:animate-pulse" />
                            <div className="mt-3 h-4 w-1/3 rounded bg-gray-100 motion-safe:animate-pulse" />
                            <div className="mt-8 space-y-3">
                                {PARAGRAPH_LINES.map((width, index) => (
                                    <div
                                        key={index}
                                        className={`h-3.5 rounded bg-gray-100 motion-safe:animate-pulse ${width}`}
                                    />
                                ))}
                            </div>
                            <div className="mt-8 h-5 w-1/2 rounded bg-gray-100 motion-safe:animate-pulse" />
                            <div className="mt-4 space-y-3">
                                {PARAGRAPH_LINES.slice(0, 4).map((width, index) => (
                                    <div
                                        key={index}
                                        className={`h-3.5 rounded bg-gray-100 motion-safe:animate-pulse ${width}`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                <aside className="hidden min-h-0 border-l border-gray-100 bg-white lg:flex lg:flex-col">
                    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-gray-100 px-3">
                        <div className="h-4 w-4 rounded bg-gray-100 motion-safe:animate-pulse" />
                        <div className="h-3 w-24 rounded bg-gray-100 motion-safe:animate-pulse" />
                    </div>
                    <div className="min-h-0 flex-1 space-y-3 overflow-hidden px-4 py-4">
                        {SOURCE_ROWS.map((width, index) => (
                            <div key={index} className="flex items-center gap-2">
                                <div className="h-4 w-4 shrink-0 rounded bg-gray-100 motion-safe:animate-pulse" />
                                <div className={`h-3 rounded bg-gray-100 motion-safe:animate-pulse ${width}`} />
                            </div>
                        ))}
                    </div>
                </aside>
            </div>
        </div>
    )
}
