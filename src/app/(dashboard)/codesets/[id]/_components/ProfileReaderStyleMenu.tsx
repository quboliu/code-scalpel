'use client'

import { useState } from 'react'
import { ALargeSmall, AlignJustify, Check, FolderTree, ListTree, MoreHorizontal, Rows3, Search, type LucideIcon } from 'lucide-react'

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

import type { ProfileLineSpacing, ProfileReaderPreferences, ProfileTypography } from './profile-reader-preferences'

function TogglePill({ checked }: { checked: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200',
                checked ? 'bg-blue-500' : 'bg-gray-200',
            )}
        >
            <span
                className={cn(
                    'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
                    checked ? 'translate-x-[18px]' : 'translate-x-0.5',
                )}
            />
        </span>
    )
}

function ProfileStyleToggleRow({
    icon: Icon,
    label,
    checked,
    onChange,
}: {
    icon: LucideIcon
    label: string
    checked: boolean
    onChange: (checked: boolean) => void
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className="flex h-9 w-full items-center gap-3 rounded-md px-2 text-left text-[14px] text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
        >
            <Icon className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.9} />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <TogglePill checked={checked} />
        </button>
    )
}

function ProfileLineSpacingControl({
    value,
    onChange,
    visible,
}: {
    value: ProfileLineSpacing
    onChange: (value: ProfileLineSpacing) => void
    visible: boolean
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    if (!visible) return null

    const options: Array<{ value: ProfileLineSpacing; label: string }> = [
        { value: 'compact', label: zh ? '紧凑' : 'Tight' },
        { value: 'normal', label: zh ? '默认' : 'Default' },
        { value: 'relaxed', label: zh ? '舒展' : 'Relaxed' },
    ]

    return (
        <div className="rounded-md px-2 py-1.5">
            <div className="flex items-center gap-3">
                <Rows3 className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.9} />
                <span className="min-w-0 flex-1 text-[14px] text-gray-800">{zh ? '行距' : 'Line spacing'}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-0.5">
                {options.map((option) => {
                    const active = value === option.value
                    return (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChange(option.value)}
                            className={cn(
                                'h-7 rounded-md text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300',
                                active ? 'bg-white text-gray-950 shadow-sm' : 'text-gray-500 hover:text-gray-950',
                            )}
                        >
                            {option.label}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

export function ProfileReaderStyleMenu({
    preferences,
    outlineOpen,
    sourceOpen,
    onTypographyChange,
    onLineSpacingChange,
    onSmallTextChange,
    onFullWidthChange,
    onOutlineOpenChange,
    onSourceOpenChange,
}: {
    preferences: ProfileReaderPreferences
    outlineOpen: boolean
    sourceOpen: boolean
    onTypographyChange: (typography: ProfileTypography) => void
    onLineSpacingChange: (lineSpacing: ProfileLineSpacing) => void
    onSmallTextChange: (checked: boolean) => void
    onFullWidthChange: (checked: boolean) => void
    onOutlineOpenChange: (checked: boolean) => void
    onSourceOpenChange: (checked: boolean) => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const [query, setQuery] = useState('')
    const normalizedQuery = query.trim().toLowerCase()
    const matches = (values: string[]) => normalizedQuery === '' || values.some((value) => value.toLowerCase().includes(normalizedQuery))
    const showFonts = matches(['font', 'type', 'default', 'serif', 'mono', '字体', '默认', '衬线', '等宽'])
    const showLineSpacing = matches(['line', 'spacing', 'leading', 'tight', 'relaxed', '行距', '紧凑', '舒展'])
    const toggleRows = [
        {
            key: 'small',
            icon: ALargeSmall,
            label: zh ? '小字号' : 'Small text',
            checked: preferences.smallText,
            onChange: onSmallTextChange,
            terms: ['small', 'text', '字号', '小字号'],
        },
        {
            key: 'full',
            icon: AlignJustify,
            label: zh ? '全宽' : 'Full width',
            checked: preferences.fullWidth,
            onChange: onFullWidthChange,
            terms: ['full', 'width', '全宽'],
        },
        {
            key: 'outline',
            icon: ListTree,
            label: zh ? '目录' : 'Outline',
            checked: outlineOpen,
            onChange: onOutlineOpenChange,
            terms: ['outline', 'toc', '目录', '大纲'],
        },
        {
            key: 'source',
            icon: FolderTree,
            label: zh ? '源码文件' : 'Source files',
            checked: sourceOpen,
            onChange: onSourceOpenChange,
            terms: ['source', 'files', '源码', '文件'],
        },
    ].filter((row) => matches([row.label, ...row.terms]))
    const fontOptions: Array<{ id: ProfileTypography; label: string; hint: string; className: string }> = [
        { id: 'default', label: zh ? '默认' : 'Default', hint: 'Ag', className: 'font-sans' },
        { id: 'serif', label: zh ? '衬线体' : 'Serif', hint: 'Ag', className: 'font-serif' },
        { id: 'mono', label: zh ? '等宽体' : 'Mono', hint: 'Ag', className: 'font-mono' },
    ]

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                    aria-label={zh ? '页面样式' : 'Page style'}
                    title={zh ? '页面样式' : 'Page style'}
                >
                    <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-[320px] rounded-xl border-gray-200 bg-white p-2 text-gray-900 shadow-[0_18px_48px_rgba(15,23,42,0.16)]">
                <div className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 text-gray-500 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                    <Search className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                    <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={zh ? '搜索样式...' : 'Search styles...'}
                        className="h-full min-w-0 flex-1 border-0 bg-transparent text-[14px] text-gray-900 outline-none placeholder:text-gray-400"
                    />
                </div>

                {showFonts ? (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                        {fontOptions.map((option) => {
                            const active = preferences.typography === option.id
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => onTypographyChange(option.id)}
                                    className={cn(
                                        'relative flex h-[70px] flex-col items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300',
                                        active && 'bg-gray-100 text-gray-950',
                                    )}
                                >
                                    {active ? <Check className="absolute right-2 top-2 h-3.5 w-3.5 text-blue-500" strokeWidth={2.2} /> : null}
                                    <span className={cn('text-[25px] leading-none', option.className, active && option.id === 'default' && 'text-blue-500')}>{option.hint}</span>
                                    <span className="mt-1 text-[12px] text-gray-500">{option.label}</span>
                                </button>
                            )
                        })}
                    </div>
                ) : null}

                {showLineSpacing || toggleRows.length > 0 ? (
                    <div className="mt-2 border-t border-gray-100 pt-2">
                        <ProfileLineSpacingControl
                            value={preferences.lineSpacing}
                            onChange={onLineSpacingChange}
                            visible={showLineSpacing}
                        />
                        {toggleRows.map((row) => (
                            <ProfileStyleToggleRow
                                key={row.key}
                                icon={row.icon}
                                label={row.label}
                                checked={row.checked}
                                onChange={row.onChange}
                            />
                        ))}
                    </div>
                ) : null}

                {!showFonts && !showLineSpacing && toggleRows.length === 0 ? (
                    <div className="px-2 py-5 text-center text-[13px] text-gray-400">{zh ? '没有匹配的样式项' : 'No matching style option'}</div>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
