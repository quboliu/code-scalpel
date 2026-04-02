'use client'

import { ChevronRight } from 'lucide-react'
import type { BreadcrumbItem } from '../_lib/types'

interface GraphBreadcrumbProps {
    items: BreadcrumbItem[]
}

export function GraphBreadcrumb({ items }: GraphBreadcrumbProps) {
    if (items.length === 0) return null

    return (
        <nav className="flex items-center gap-1 border-b bg-muted/30 px-5 py-1.5 text-xs">
            {items.map((item, i) => {
                const isLast = i === items.length - 1
                return (
                    <span key={i} className="flex items-center gap-1">
                        {i > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground/60" />}
                        {isLast ? (
                            <span className="font-medium text-foreground">{item.label}</span>
                        ) : (
                            <button
                                onClick={item.onClick}
                                className="text-muted-foreground hover:text-foreground hover:underline transition-colors"
                            >
                                {item.label}
                            </button>
                        )}
                    </span>
                )
            })}
        </nav>
    )
}
