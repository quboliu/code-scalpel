'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
    BookOpenText,
    FileText,
    Hash,
    Languages,
    ListTree,
    PanelLeftClose,
    PanelLeftOpen,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'

const PROFILE_HEADING_PREFIX = 'profile-card-heading-'
const PROFILE_READER_PROSE_CLASS = [
    'profile-card-prose',
    'prose',
    'prose-slate',
    'dark:prose-invert',
    'max-w-none',
    'prose-headings:scroll-mt-8',
    'prose-h1:mb-5',
    'prose-h1:border-b',
    'prose-h1:border-border',
    'prose-h1:pb-4',
    'prose-h1:text-2xl',
    'prose-h1:font-semibold',
    'prose-h2:mt-10',
    'prose-h2:border-b',
    'prose-h2:border-border/70',
    'prose-h2:pb-2',
    'prose-h2:text-lg',
    'prose-h2:font-semibold',
    'prose-h3:text-base',
    'prose-p:leading-7',
    'prose-li:leading-7',
    'prose-table:text-sm',
    'prose-th:bg-muted/60',
    'prose-th:font-semibold',
    'prose-td:align-top',
    'prose-pre:border',
    'prose-pre:border-border',
    'prose-pre:bg-muted',
    'prose-pre:text-foreground',
].join(' ')

export interface ProfileCardMetrics {
    sections: number
    words: number
    readingMinutes: number
}

export function getProfileCardMetrics(markdown: string, headingCount: number, locale: string): ProfileCardMetrics {
    const withoutCode = markdown
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`[^`]*`/g, ' ')
    const cjkChars = withoutCode.match(/[\u4e00-\u9fff]/g)?.length ?? 0
    const latinWords = withoutCode.match(/[A-Za-z0-9][A-Za-z0-9_-]*/g)?.length ?? 0
    const words = locale === 'zh'
        ? Math.max(cjkChars, latinWords)
        : Math.max(latinWords, Math.ceil(cjkChars / 2))
    const readingMinutes = Math.max(1, Math.ceil(words / (locale === 'zh' ? 500 : 220)))

    return {
        sections: headingCount,
        words,
        readingMinutes,
    }
}

function formatCount(value: number): string {
    return new Intl.NumberFormat('en-US').format(value)
}

function MetricChip({ icon, label, value, accent }: {
    icon: ReactNode
    label: string
    value: string
    accent: string
}) {
    return (
        <div className="flex min-w-0 items-center gap-2 rounded-md border border-border/70 bg-background/80 px-2.5 py-2 shadow-sm">
            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', accent)}>
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block truncate text-[11px] font-medium text-muted-foreground">{label}</span>
                <span className="block truncate text-xs font-semibold text-foreground">{value}</span>
            </span>
        </div>
    )
}

export function ProfileCardReader({ markdown, locale, path }: { markdown: string; locale: string; path?: string }) {
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const metrics = useMemo(() => getProfileCardMetrics(markdown, headings.length, locale), [markdown, headings.length, locale])
    const [outlineCollapsed, setOutlineCollapsed] = useState(false)
    const [activeId, setActiveId] = useState('')
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        setActiveId(headings[0]?.id || '')
    }, [headings])

    useEffect(() => {
        const container = scrollContainerRef.current
        if (!container || headings.length === 0) return

        let frame = 0
        const updateActiveHeading = () => {
            frame = 0
            const isAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 2
            if (isAtBottom) {
                setActiveId((prev) => prev === headings[headings.length - 1].id ? prev : headings[headings.length - 1].id)
                return
            }

            const markerTop = container.getBoundingClientRect().top + 64
            let current = headings[0]?.id || ''

            for (const heading of headings) {
                const element = document.getElementById(heading.id)
                if (!element) continue
                if (element.getBoundingClientRect().top <= markerTop) {
                    current = heading.id
                } else {
                    break
                }
            }

            setActiveId((prev) => prev === current ? prev : current)
        }

        const onScroll = () => {
            if (frame) return
            frame = window.requestAnimationFrame(updateActiveHeading)
        }

        updateActiveHeading()
        container.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onScroll, { passive: true })

        return () => {
            container.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onScroll)
            if (frame) window.cancelAnimationFrame(frame)
        }
    }, [headings])

    const scrollToHeading = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
        event.preventDefault()
        const container = scrollContainerRef.current
        const target = document.getElementById(id)
        if (!container || !target) return

        const containerTop = container.getBoundingClientRect().top
        const targetTop = target.getBoundingClientRect().top
        container.scrollTo({
            top: targetTop - containerTop + container.scrollTop - 24,
            behavior: 'smooth',
        })
        setActiveId(id)
        if (window.innerWidth < 1024) {
            setOutlineCollapsed(true)
        }
    }

    const outlineTitle = locale === 'zh' ? '大纲' : 'Outline'
    const toggleTitle = outlineCollapsed
        ? (locale === 'zh' ? '展开大纲' : 'Expand outline')
        : (locale === 'zh' ? '收起大纲' : 'Collapse outline')
    const languageLabel = locale === 'zh' ? '中文' : 'English'
    const sectionLabel = locale === 'zh' ? '章节' : 'Sections'
    const lengthLabel = locale === 'zh' ? '规模' : 'Length'
    const readLabel = locale === 'zh' ? '阅读' : 'Read'
    const fileLabel = path || (locale === 'zh' ? 'profile-card.md' : 'profile-card.en.md')
    const lengthValue = locale === 'zh' ? `${formatCount(metrics.words)} 字` : `${formatCount(metrics.words)} words`
    const readingValue = locale === 'zh' ? `${metrics.readingMinutes} 分钟` : `${metrics.readingMinutes} min`

    return (
        <div className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-sm">
            <div className="border-b border-border/70 bg-muted/30 px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                    <div className="min-w-0">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="rounded-md border-sky-200 bg-sky-50 px-2 text-[11px] font-medium text-sky-700 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-300">
                                Profile Card
                            </Badge>
                            <span className="truncate font-mono text-[11px] text-muted-foreground">{fileLabel}</span>
                        </div>
                        <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-background shadow-sm">
                                <BookOpenText className="h-5 w-5 text-foreground" />
                            </span>
                            <div className="min-w-0">
                                <h3 className="truncate text-base font-semibold text-foreground">
                                    {headings[0]?.text || (locale === 'zh' ? '项目技术画像' : 'Project Intelligence Report')}
                                </h3>
                                <p className="truncate text-xs text-muted-foreground">
                                    {locale === 'zh' ? '项目结构、核心链路、复杂度与阅读路线' : 'Architecture, execution paths, complexity, and reading route'}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[520px]">
                        <MetricChip
                            icon={<ListTree className="h-3.5 w-3.5 text-sky-700 dark:text-sky-300" />}
                            label={sectionLabel}
                            value={formatCount(metrics.sections)}
                            accent="bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
                        />
                        <MetricChip
                            icon={<Hash className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />}
                            label={lengthLabel}
                            value={lengthValue}
                            accent="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        />
                        <MetricChip
                            icon={<FileText className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" />}
                            label={readLabel}
                            value={readingValue}
                            accent="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                        />
                        <MetricChip
                            icon={<Languages className="h-3.5 w-3.5 text-violet-700 dark:text-violet-300" />}
                            label={locale === 'zh' ? '语言' : 'Language'}
                            value={languageLabel}
                            accent="bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300"
                        />
                    </div>
                </div>
            </div>

            <div className="flex h-[min(760px,calc(100vh-176px))] min-h-[460px] flex-col overflow-hidden lg:flex-row">
                {headings.length > 0 && (
                    <aside
                        className={cn(
                            'shrink-0 border-b border-border/70 bg-muted/20 lg:border-b-0 lg:border-r',
                            outlineCollapsed ? 'lg:w-14' : 'lg:w-72'
                        )}
                    >
                        <div
                            className={cn(
                                'flex h-12 items-center border-b border-border/70 px-3',
                                outlineCollapsed ? 'justify-center lg:px-0' : 'justify-between'
                            )}
                        >
                            {!outlineCollapsed && (
                                <div className="flex min-w-0 items-center gap-2">
                                    <ListTree className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <span className="truncate text-xs font-semibold text-muted-foreground">
                                        {outlineTitle}
                                    </span>
                                </div>
                            )}
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                title={toggleTitle}
                                className="h-8 w-8 shrink-0"
                                onClick={() => setOutlineCollapsed((prev) => !prev)}
                            >
                                {outlineCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                            </Button>
                        </div>

                        {!outlineCollapsed && (
                            <nav className="max-h-56 overflow-auto p-2 lg:max-h-[calc(760px-48px)]" aria-label={outlineTitle}>
                                {headings.map((heading) => (
                                    <a
                                        key={heading.id}
                                        href={`#${heading.id}`}
                                        onClick={(event) => scrollToHeading(event, heading.id)}
                                        className={cn(
                                            'mb-1 grid min-h-9 grid-cols-[3px_1fr] overflow-hidden rounded-md text-left text-xs leading-5 transition-colors',
                                            activeId === heading.id
                                                ? 'bg-background text-foreground shadow-sm'
                                                : 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
                                        )}
                                    >
                                        <span className={cn('block rounded-full', activeId === heading.id ? 'bg-primary' : 'bg-transparent')} />
                                        <span
                                            className="line-clamp-2 px-2.5 py-1.5"
                                            style={{ paddingLeft: `${10 + Math.max(0, heading.depth - 1) * 12}px` }}
                                        >
                                            {heading.text}
                                        </span>
                                    </a>
                                ))}
                            </nav>
                        )}
                    </aside>
                )}

                <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-auto bg-background">
                    <article className="mx-auto w-full max-w-5xl px-5 py-7 sm:px-8 lg:px-10 lg:py-9">
                        <MarkdownView
                            markdown={markdown}
                            className={PROFILE_READER_PROSE_CLASS}
                            headingAnchors
                            headingIdPrefix={PROFILE_HEADING_PREFIX}
                        />
                    </article>
                </div>
            </div>
        </div>
    )
}
