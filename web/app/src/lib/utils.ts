import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-US', {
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
            return 'text-green-600 bg-green-100'
        case 'failed':
        case 'timeout':
            return 'text-red-600 bg-red-100'
        case 'processing':
            return 'text-blue-600 bg-blue-100'
        case 'pending':
        default:
            return 'text-yellow-600 bg-yellow-100'
    }
}
