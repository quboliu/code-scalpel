import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Locale } from '@/lib/i18n'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export function formatDate(dateString: string, locale: Locale = 'en'): string {
    return new Date(dateString).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

export function getStatusColor(status: string): string {
    switch (status) {
        case 'success':
            return 'text-emerald-700 bg-emerald-100'
        case 'failed':
        case 'timeout':
            return 'text-red-700 bg-red-100'
        case 'cancelled':
            return 'text-slate-700 bg-slate-200'
        case 'relayed':
            return 'text-violet-700 bg-violet-100'
        case 'processing':
            return 'text-cyan-700 bg-cyan-100'
        case 'pending':
        default:
            return 'text-amber-700 bg-amber-100'
    }
}
