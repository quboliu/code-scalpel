'use client'

import { BookOpen, Check, Loader2, Pencil } from 'lucide-react'
import type { Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { SaveStatus, ViewMode } from './document-detail-model'

export function ViewModeSwitch({ value, onChange, locale }: { value: ViewMode; onChange: (mode: ViewMode) => void; locale: Locale }) {
    return (
        <div className="inline-flex h-8 shrink-0 items-center rounded-lg border border-gray-200 bg-white p-0.5 text-gray-500 dark:border-gray-800 dark:bg-gray-950">
            <button
                type="button"
                onClick={() => onChange('read')}
                className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
                    value === 'read' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100',
                )}
            >
                <BookOpen className="h-3 w-3" />
                {locale === 'zh' ? '阅读' : 'Read'}
            </button>
            <button
                type="button"
                onClick={() => onChange('edit')}
                className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
                    value === 'edit' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100',
                )}
            >
                <Pencil className="h-3 w-3" />
                {locale === 'zh' ? '编辑' : 'Edit'}
            </button>
        </div>
    )
}

export function SaveStatusPill({ status, locale }: { status: SaveStatus; locale: Locale }) {
    return (
        <div className="inline-flex h-8 min-w-[82px] items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-500 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">
            {status === 'saving' ? (
                <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {locale === 'zh' ? '保存中' : 'Saving'}
                </>
            ) : null}
            {status === 'saved' ? (
                <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    {locale === 'zh' ? '已保存' : 'Saved'}
                </>
            ) : null}
            {status === 'error' ? <span className="text-destructive">{locale === 'zh' ? '保存失败' : 'Save failed'}</span> : null}
            {status === 'idle' ? (locale === 'zh' ? '就绪' : 'Ready') : null}
        </div>
    )
}
