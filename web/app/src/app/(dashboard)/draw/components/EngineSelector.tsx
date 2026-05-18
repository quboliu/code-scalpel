'use client'

import { cn } from '@/lib/utils'
import { ENGINE_REGISTRY, REGISTERED_ENGINE_IDS, type RegisteredEngineId } from '../lib/engines/registry'

export function EngineSelector({
    value,
    onChange,
}: {
    value: RegisteredEngineId
    onChange: (next: RegisteredEngineId) => void
}) {
    return (
        <div className="flex items-center gap-1 rounded-md border border-border bg-muted/40 p-1">
            {REGISTERED_ENGINE_IDS.map((id) => {
                const adapter = ENGINE_REGISTRY[id]
                const Icon = adapter.icon
                const active = id === value
                return (
                    <button
                        key={id}
                        type="button"
                        onClick={() => onChange(id)}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs transition-colors',
                            active
                                ? 'bg-background text-foreground shadow-sm dark:bg-primary/15 dark:text-primary dark:shadow-none'
                                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                        )}
                    >
                        <Icon className="h-3.5 w-3.5" />
                        {adapter.name}
                    </button>
                )
            })}
        </div>
    )
}
