import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function AssetGrid({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3', className)} {...props} />
}
