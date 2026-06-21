import { cn } from '@/lib/utils'

export interface CardSkeletonProps {
    className?: string
}

export function CardSkeleton({ className }: CardSkeletonProps) {
    return (
        <div className={cn('h-[168px] rounded-xl border border-black/[0.06] bg-white p-4 shadow-sm', className)}>
            <div className="flex animate-pulse items-center gap-2">
                <div className="h-6 w-6 rounded-md bg-neutral-100" />
                <div className="h-3 w-20 rounded bg-neutral-100" />
                <div className="ml-auto h-3 w-16 rounded bg-neutral-100" />
            </div>
            <div className="mt-4 animate-pulse space-y-2">
                <div className="h-4 w-2/3 rounded bg-neutral-100" />
                <div className="h-3 w-full rounded bg-neutral-100" />
                <div className="h-3 w-4/5 rounded bg-neutral-100" />
            </div>
            <div className="mt-4 flex animate-pulse gap-2">
                <div className="h-5 w-16 rounded-full bg-neutral-100" />
                <div className="h-5 w-20 rounded-full bg-neutral-100" />
                <div className="h-5 w-14 rounded-full bg-neutral-100" />
            </div>
            <div className="mt-4 h-px bg-neutral-100" />
            <div className="mt-3 flex animate-pulse gap-3">
                <div className="h-3 w-16 rounded bg-neutral-100" />
                <div className="h-3 w-20 rounded bg-neutral-100" />
            </div>
        </div>
    )
}
