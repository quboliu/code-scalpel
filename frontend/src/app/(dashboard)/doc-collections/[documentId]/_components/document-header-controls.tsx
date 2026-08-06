'use client'

import { AlertCircle, BookOpen, Check, Loader2, Pencil } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { SaveStatus, ViewMode } from './document-detail-model'

export function ViewModeSwitch({ value, onChange }: { value: ViewMode; onChange: (mode: ViewMode) => void }) {
    const { t } = useI18n()
    return (
        <div
            role="group"
            aria-label={t('docReader.viewModeGroup')}
            className="inline-flex h-8 shrink-0 items-center rounded-lg border border-gray-200 bg-white p-0.5 text-gray-500 dark:border-gray-800 dark:bg-gray-950"
        >
            <button
                type="button"
                aria-pressed={value === 'read'}
                onClick={() => onChange('read')}
                className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
                    value === 'read' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100',
                )}
            >
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                {t('docReader.readMode')}
            </button>
            <button
                type="button"
                aria-pressed={value === 'edit'}
                onClick={() => onChange('edit')}
                className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
                    value === 'edit' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100',
                )}
            >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                {t('docReader.editMode')}
            </button>
        </div>
    )
}

function formatAbsoluteTime(timestamp: number) {
    const date = new Date(timestamp)
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function SaveStatusPill({
    status,
    savedAt,
    onRetry,
}: {
    status: SaveStatus
    /** 最近一次成功保存的绝对时间戳（ms）；saved 态展示 HH:mm，不随时间漂移。 */
    savedAt: number | null
    /** error 态的真实重试动作（重放最近一次失败的保存/抽取）；为空时按钮禁用。 */
    onRetry?: (() => void) | null
}) {
    const { t } = useI18n()

    if (status === 'error') {
        return (
            <button
                type="button"
                onClick={() => onRetry?.()}
                disabled={!onRetry}
                aria-label={t('docReader.retrySave')}
                title={t('docReader.retrySave')}
                className="inline-flex h-8 min-w-[82px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-950/70"
            >
                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                {t('docReader.saveFailed')}
            </button>
        )
    }

    return (
        <div className="inline-flex h-8 min-w-[82px] items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-500 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">
            {status === 'saving' ? (
                <>
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    {t('docReader.saving')}
                </>
            ) : null}
            {status === 'saved' ? (
                <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    {savedAt ? t('docReader.savedAtTime', { time: formatAbsoluteTime(savedAt) }) : t('docReader.saved')}
                </>
            ) : null}
            {status === 'idle' ? t('docReader.ready') : null}
        </div>
    )
}
