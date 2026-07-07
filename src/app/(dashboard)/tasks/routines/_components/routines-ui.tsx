'use client'

import type { ReactNode } from 'react'
import { Repeat, X } from 'lucide-react'
import { AssetCard } from '@/components/hf/AssetCard'
import { cn } from '@/lib/utils'

export function KpiCard({ label, value, tone, zh }: { label: string; value: number; tone?: string; zh: boolean }) {
    return (
        <AssetCard
            title={<span className={cn('text-2xl font-bold tabular-nums text-neutral-950', tone)}>{value}</span>}
            titleText={String(value)}
            description={label}
            typeLabel={zh ? '指标' : 'Metric'}
            typeIcon={<Repeat className="h-3.5 w-3.5" />}
            typeIconClassName="border-emerald-100 bg-emerald-50 text-emerald-700"
            updatedLabel={zh ? '例程' : 'Routines'}
            tags={[{ key: 'label', label, variant: 'neutral' }]}
        />
    )
}

export function FilterChip({
    children,
    onRemove,
    removeLabel,
}: {
    children: ReactNode
    onRemove: () => void
    removeLabel: string
}) {
    return (
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-black/[0.08] bg-neutral-50 py-0.5 pl-2.5 pr-1 text-[12px] text-neutral-800">
            <span className="inline-flex min-w-0 items-center gap-1.5">{children}</span>
            <button
                type="button"
                onClick={onRemove}
                aria-label={removeLabel}
                className="rounded-full p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}
