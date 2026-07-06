'use client'

import { useState, type ReactNode } from 'react'
import type { Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { GlobeIcon, LockIcon } from './doc-filter-icons'
import { articleTagColor } from './doc-collections-model'
import type { DocLibraryState } from './use-doc-library'

export function DocFilterRail({ library, locale, isLoading }: { library: DocLibraryState; locale: Locale; isLoading: boolean }) {
    return (
        <>
            <FacetGroup title={locale === 'zh' ? '主题' : 'Topics'} badge={library.activeTags.size || undefined}>
                {library.shownTopics.map((tag) => (
                    <Pill
                        key={tag.name}
                        active={library.activeTags.has(tag.name)}
                        count={tag.count}
                        dot={articleTagColor(tag.name).fg}
                        onClick={() => library.toggleTag(tag.name)}
                    >
                        {tag.name}
                    </Pill>
                ))}
                {library.topicTags.length > 12 ? (
                    <button onClick={() => library.setShowAllTags((value) => !value)} className="tag tag-white text-blue-600 dark:text-blue-400">
                        {library.showAllTags ? (locale === 'zh' ? '收起' : 'Less') : `+ ${library.topicTags.length - 12}`}
                    </button>
                ) : null}
                {!library.topicTags.length && !isLoading ? <span className="text-xs text-gray-400">—</span> : null}
            </FacetGroup>

            <FacetGroup title={locale === 'zh' ? '来源' : 'Source'}>
                {library.sourceOptions.map((option) => (
                    <Pill
                        key={option.value}
                        active={library.source === option.value}
                        count={option.count}
                        icon={option.icon}
                        onClick={() => library.setSource(option.value)}
                    >
                        {option.label}
                    </Pill>
                ))}
            </FacetGroup>

            {library.visibilityFacets.length > 0 ? (
                <FacetGroup title={locale === 'zh' ? '可见性' : 'Visibility'} badge={library.activeVis.size || undefined}>
                    {library.visibilityFacets.map(([visibility, count]) => (
                        <Pill
                            key={visibility}
                            active={library.activeVis.has(visibility)}
                            count={count}
                            icon={visibility === 'public' ? <GlobeIcon /> : <LockIcon />}
                            onClick={() => library.toggleVisibility(visibility)}
                        >
                            {library.visibilityLabel(visibility)}
                        </Pill>
                    ))}
                </FacetGroup>
            ) : null}
        </>
    )
}

function FacetGroup({ title, badge, children }: { title: string; badge?: number; children: ReactNode }) {
    const [open, setOpen] = useState(true)
    return (
        <div className="border-b border-gray-100 py-3 dark:border-gray-800">
            <button type="button" onClick={() => setOpen((value) => !value)} className="mb-2 flex w-full items-center gap-1.5 text-left">
                <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">{title}</span>
                {badge ? <span className="rounded-full bg-black px-1.5 text-[10px] leading-tight text-white dark:bg-white dark:text-black">{badge}</span> : null}
                <svg className={cn('ml-auto h-3.5 w-3.5 flex-none text-gray-400 transition-transform', open && 'rotate-90')} viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
            {open ? <div className="flex flex-wrap gap-1.5">{children}</div> : null}
        </div>
    )
}

function Pill({
    active,
    count,
    dot,
    icon,
    onClick,
    children,
}: {
    active: boolean
    count?: number
    dot?: string
    icon?: ReactNode
    onClick: () => void
    children: ReactNode
}) {
    return (
        <button type="button" onClick={onClick} className={cn('tag', active ? 'tag-active' : 'tag-white')}>
            {icon ? (
                <span className="flex-none">{icon}</span>
            ) : dot ? (
                <span className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: dot }} />
            ) : null}
            <span className="truncate">{children}</span>
            {count != null ? <span className="opacity-60">{count}</span> : null}
        </button>
    )
}
