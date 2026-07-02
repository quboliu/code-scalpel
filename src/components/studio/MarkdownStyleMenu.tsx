'use client'

/* Reading-style menu — ported from code-scalpel's ProfileReaderStyleMenu (+ its
   ProfileLineSpacingControl / ProfileStyleToggleRow / TogglePill helpers) in
   src/app/(dashboard)/codesets/[id]/page.tsx. Adapted for v2: Radix Popover instead of the
   Radix DropdownMenu component (v2 ships @radix-ui/react-popover, not dropdown-menu),
   Chinese labels inline (v2 has no i18n), and the "source files" toggle dropped (Studio's
   canvas has no source-files rail — that role is the left FileTree). */

import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { ALargeSmall, AlignJustify, Check, ListTree, MoreHorizontal, Rows3, Search, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/cn'
import type { MarkdownLineSpacing, MarkdownTypography, StudioReaderPreferences } from '@/lib/studio/readerPreferences'

function TogglePill({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200',
        checked ? 'bg-blue-500' : 'bg-gray-200 dark:bg-gray-700',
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

function StyleToggleRow({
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
      className="flex h-9 w-full items-center gap-3 rounded-md px-2 text-left text-[14px] text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:text-gray-200 dark:hover:bg-gray-800"
    >
      <Icon className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.9} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <TogglePill checked={checked} />
    </button>
  )
}

function LineSpacingControl({
  value,
  onChange,
  visible,
}: {
  value: MarkdownLineSpacing
  onChange: (value: MarkdownLineSpacing) => void
  visible: boolean
}) {
  if (!visible) return null
  const options: Array<{ value: MarkdownLineSpacing; label: string }> = [
    { value: 'compact', label: 'Compact' },
    { value: 'normal', label: 'Default' },
    { value: 'relaxed', label: 'Relaxed' },
  ]
  return (
    <div className="rounded-md px-2 py-1.5">
      <div className="flex items-center gap-3">
        <Rows3 className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.9} />
        <span className="min-w-0 flex-1 text-[14px] text-gray-800 dark:text-gray-200">Line spacing</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-800">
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
                active
                  ? 'bg-white text-gray-950 shadow-sm dark:bg-gray-950 dark:text-gray-100'
                  : 'text-gray-500 hover:text-gray-950 dark:hover:text-gray-200',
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

export interface MarkdownStyleMenuProps {
  preferences: StudioReaderPreferences
  onTypographyChange: (typography: MarkdownTypography) => void
  onLineSpacingChange: (lineSpacing: MarkdownLineSpacing) => void
  onSmallTextChange: (checked: boolean) => void
  onFullWidthChange: (checked: boolean) => void
  onOutlineOpenChange: (checked: boolean) => void
}

export function MarkdownStyleMenu({
  preferences,
  onTypographyChange,
  onLineSpacingChange,
  onSmallTextChange,
  onFullWidthChange,
  onOutlineOpenChange,
}: MarkdownStyleMenuProps) {
  const [query, setQuery] = useState('')
  const normalizedQuery = query.trim().toLowerCase()
  const matches = (values: string[]) =>
    normalizedQuery === '' || values.some((value) => value.toLowerCase().includes(normalizedQuery))
  const showFonts = matches(['font', 'type', 'default', 'serif', 'mono'])
  const showLineSpacing = matches(['line', 'spacing', 'leading', 'tight', 'relaxed'])
  const toggleRows = [
    {
      key: 'small',
      icon: ALargeSmall,
      label: 'Small text',
      checked: preferences.smallText,
      onChange: onSmallTextChange,
      terms: ['small', 'text'],
    },
    {
      key: 'full',
      icon: AlignJustify,
      label: 'Full width',
      checked: preferences.fullWidth,
      onChange: onFullWidthChange,
      terms: ['full', 'width'],
    },
    {
      key: 'outline',
      icon: ListTree,
      label: 'Outline',
      checked: preferences.outlineOpen,
      onChange: onOutlineOpenChange,
      terms: ['outline', 'toc'],
    },
  ].filter((row) => matches([row.label, ...row.terms]))
  const fontOptions: Array<{ id: MarkdownTypography; label: string; hint: string; className: string }> = [
    { id: 'default', label: 'Default', hint: 'Ag', className: 'font-sans' },
    { id: 'serif', label: 'Serif', hint: 'Ag', className: 'font-serif' },
    { id: 'mono', label: 'Mono', hint: 'Ag', className: 'font-mono' },
  ]

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:hover:bg-gray-800 dark:hover:text-gray-100"
          aria-label="Page style"
          title="Page style"
        >
          <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={2.1} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[320px] rounded-xl border border-gray-200 bg-white p-2 text-gray-900 shadow-[0_18px_48px_rgba(15,23,42,0.16)] dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        >
          <div className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 text-gray-500 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 dark:border-gray-700 dark:bg-gray-900">
            <Search className="h-4 w-4 shrink-0" strokeWidth={1.9} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search styles..."
              className="h-full min-w-0 flex-1 border-0 bg-transparent text-[14px] text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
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
                      'relative flex h-[70px] flex-col items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:text-gray-200 dark:hover:bg-gray-800',
                      active && 'bg-gray-100 text-gray-950 dark:bg-gray-800 dark:text-gray-100',
                    )}
                  >
                    {active ? <Check className="absolute right-2 top-2 h-3.5 w-3.5 text-blue-500" strokeWidth={2.2} /> : null}
                    <span className={cn('text-[25px] leading-none', option.className)}>{option.hint}</span>
                    <span className="mt-1 text-[12px] text-gray-500">{option.label}</span>
                  </button>
                )
              })}
            </div>
          ) : null}

          {showLineSpacing || toggleRows.length > 0 ? (
            <div className="mt-2 border-t border-gray-100 pt-2 dark:border-gray-800">
              <LineSpacingControl value={preferences.lineSpacing} onChange={onLineSpacingChange} visible={showLineSpacing} />
              {toggleRows.map((row) => (
                <StyleToggleRow key={row.key} icon={row.icon} label={row.label} checked={row.checked} onChange={row.onChange} />
              ))}
            </div>
          ) : null}

          {!showFonts && !showLineSpacing && toggleRows.length === 0 ? (
            <div className="px-2 py-5 text-center text-[13px] text-gray-400">No matching style options</div>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export default MarkdownStyleMenu
