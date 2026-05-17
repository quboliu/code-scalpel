'use client'

import { useCallback, useState } from 'react'
import { X } from 'lucide-react'
import {
    DIAGRAM_TEMPLATES,
    TEMPLATE_CATEGORIES,
    type DiagramTemplate,
} from '@/app/(dashboard)/draw/_legacy/lib/drawing/templates'

interface TemplateDialogProps {
    open: boolean
    onClose: () => void
    onSelect: (template: DiagramTemplate) => void
}

export function TemplateDialog({ open, onClose, onSelect }: TemplateDialogProps) {
    const [activeCategory, setActiveCategory] = useState<string | null>(null)

    const filtered = activeCategory
        ? DIAGRAM_TEMPLATES.filter((t) => t.category === activeCategory)
        : DIAGRAM_TEMPLATES

    const handleSelect = useCallback(
        (template: DiagramTemplate) => {
            onSelect(template)
            onClose()
        },
        [onSelect, onClose],
    )

    if (!open) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-foreground/20 backdrop-blur-sm" onClick={onClose} />

            {/* Dialog */}
            <div className="relative w-full max-w-2xl rounded-xl border border-border bg-background shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border px-5 py-3">
                    <h2 className="text-sm font-semibold text-foreground">Diagram Templates</h2>
                    <button
                        onClick={onClose}
                        className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Category filter */}
                <div className="flex gap-1 border-b border-border px-5 py-2">
                    <CategoryChip
                        label="All"
                        active={activeCategory === null}
                        onClick={() => setActiveCategory(null)}
                    />
                    {TEMPLATE_CATEGORIES.map((cat) => (
                        <CategoryChip
                            key={cat}
                            label={cat}
                            active={activeCategory === cat}
                            onClick={() => setActiveCategory(cat)}
                        />
                    ))}
                </div>

                {/* Templates grid */}
                <div className="max-h-[60vh] overflow-y-auto p-5">
                    <div className="grid grid-cols-2 gap-3">
                        {filtered.map((template) => (
                            <button
                                key={template.id}
                                onClick={() => handleSelect(template)}
                                className="group rounded-lg border border-border p-3 text-left transition-all hover:border-foreground/30 hover:shadow-sm"
                            >
                                <div className="mb-1 flex items-center justify-between">
                                    <h3 className="text-xs font-semibold text-foreground">
                                        {template.name}
                                    </h3>
                                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                        {template.category}
                                    </span>
                                </div>
                                <p className="text-[11px] leading-relaxed text-muted-foreground">
                                    {template.description}
                                </p>
                                {/* Code preview */}
                                <pre className="mt-2 max-h-16 overflow-hidden rounded bg-muted/50 px-2 py-1 text-[10px] leading-tight text-muted-foreground">
                                    {template.mermaidCode.slice(0, 120)}...
                                </pre>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

function CategoryChip({
    label,
    active,
    onClick,
}: {
    label: string
    active: boolean
    onClick: () => void
}) {
    return (
        <button
            onClick={onClick}
            className={`rounded-full px-2.5 py-0.5 text-[11px] transition-colors ${
                active
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
        >
            {label}
        </button>
    )
}
