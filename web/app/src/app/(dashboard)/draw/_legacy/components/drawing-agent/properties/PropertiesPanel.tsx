'use client'

import { useCallback, useMemo } from 'react'
import {
    AlignCenterHorizontal,
    AlignCenterVertical,
    AlignEndHorizontal,
    AlignEndVertical,
    AlignStartHorizontal,
    AlignStartVertical,
    Columns3,
    Rows3,
} from 'lucide-react'
import { useDrawingStore } from '../store/drawing-store'
import type { ElementProperties } from '@/app/(dashboard)/draw/_legacy/lib/drawing/types'

interface PropertyFieldProps {
    label: string
    value: string | number
    type?: 'text' | 'number' | 'color'
    onChange: (value: string | number) => void
}

function PropertyField({ label, value, type = 'text', onChange }: PropertyFieldProps) {
    return (
        <div className="flex items-center gap-2">
            <label className="w-20 shrink-0 text-xs text-muted-foreground">{label}</label>
            {type === 'color' ? (
                <div className="flex items-center gap-1.5">
                    <input
                        type="color"
                        value={String(value)}
                        onChange={(e) => onChange(e.target.value)}
                        className="h-6 w-6 cursor-pointer rounded border border-border"
                    />
                    <input
                        type="text"
                        value={String(value)}
                        onChange={(e) => onChange(e.target.value)}
                        className="h-7 flex-1 rounded border border-border bg-background px-2 text-xs"
                    />
                </div>
            ) : (
                <input
                    type={type}
                    value={value}
                    onChange={(e) =>
                        onChange(type === 'number' ? Number(e.target.value) : e.target.value)
                    }
                    className="h-7 flex-1 rounded border border-border bg-background px-2 text-xs"
                    step={type === 'number' ? 1 : undefined}
                />
            )}
        </div>
    )
}

function AlignButton({
    icon: Icon,
    title,
    onClick,
}: {
    icon: React.ComponentType<{ className?: string }>
    title: string
    onClick: () => void
}) {
    return (
        <button
            onClick={onClick}
            title={title}
            className="flex h-7 w-7 items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
            <Icon className="h-3.5 w-3.5" />
        </button>
    )
}

export function PropertiesPanel() {
    const { elements, selectedElementIds, updateElementProperties } = useDrawingStore()

    const selectedElements = useMemo(() => {
        if (selectedElementIds.length === 0) return []
        return elements.filter((el) => selectedElementIds.includes(el.id))
    }, [elements, selectedElementIds])

    const selectedElement = selectedElements.length === 1 ? selectedElements[0] : null

    const handlePropertyChange = useCallback(
        (key: keyof ElementProperties, value: string | number) => {
            if (!selectedElement) return
            updateElementProperties(selectedElement.id, { [key]: value })
        },
        [selectedElement, updateElementProperties],
    )

    // --- Batch alignment operations ---
    const alignElements = useCallback(
        (axis: 'x' | 'y', alignment: 'start' | 'center' | 'end') => {
            if (selectedElements.length < 2) return

            const els = selectedElements.map((el) => el as Record<string, any>)

            if (axis === 'x') {
                const values = els.map((e) => ({
                    left: e.x as number,
                    right: (e.x as number) + (e.width as number || 0),
                    center: (e.x as number) + (e.width as number || 0) / 2,
                }))
                let target: number
                if (alignment === 'start') target = Math.min(...values.map((v) => v.left))
                else if (alignment === 'end') target = Math.max(...values.map((v) => v.right))
                else target = values.reduce((s, v) => s + v.center, 0) / values.length

                for (let i = 0; i < els.length; i++) {
                    let newX: number
                    if (alignment === 'start') newX = target
                    else if (alignment === 'end') newX = target - (els[i].width as number || 0)
                    else newX = target - (els[i].width as number || 0) / 2
                    updateElementProperties(els[i].id as string, { x: Math.round(newX) })
                }
            } else {
                const values = els.map((e) => ({
                    top: e.y as number,
                    bottom: (e.y as number) + (e.height as number || 0),
                    center: (e.y as number) + (e.height as number || 0) / 2,
                }))
                let target: number
                if (alignment === 'start') target = Math.min(...values.map((v) => v.top))
                else if (alignment === 'end') target = Math.max(...values.map((v) => v.bottom))
                else target = values.reduce((s, v) => s + v.center, 0) / values.length

                for (let i = 0; i < els.length; i++) {
                    let newY: number
                    if (alignment === 'start') newY = target
                    else if (alignment === 'end') newY = target - (els[i].height as number || 0)
                    else newY = target - (els[i].height as number || 0) / 2
                    updateElementProperties(els[i].id as string, { y: Math.round(newY) })
                }
            }
        },
        [selectedElements, updateElementProperties],
    )

    const distributeElements = useCallback(
        (axis: 'x' | 'y') => {
            if (selectedElements.length < 3) return

            const els = selectedElements
                .map((el) => el as Record<string, any>)
                .sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y))

            const prop = axis === 'x' ? 'x' : 'y'
            const sizeProp = axis === 'x' ? 'width' : 'height'

            const first = els[0]
            const last = els[els.length - 1]
            const totalSpan =
                ((last[prop] as number) + (last[sizeProp] as number || 0)) -
                (first[prop] as number)
            const totalElementSize = els.reduce((s, e) => s + ((e[sizeProp] as number) || 0), 0)
            const gap = (totalSpan - totalElementSize) / (els.length - 1)

            let current = first[prop] as number + ((first[sizeProp] as number) || 0) + gap
            for (let i = 1; i < els.length - 1; i++) {
                updateElementProperties(els[i].id as string, {
                    [prop]: Math.round(current),
                })
                current += ((els[i][sizeProp] as number) || 0) + gap
            }
        },
        [selectedElements, updateElementProperties],
    )

    // --- Render ---

    if (selectedElements.length === 0) {
        return (
            <div className="flex h-full flex-col border-l border-border bg-muted/20">
                <div className="border-b border-border px-3 py-2">
                    <h3 className="text-xs font-semibold text-foreground">Properties</h3>
                </div>
                <div className="flex flex-1 items-center justify-center p-4">
                    <p className="text-center text-xs text-muted-foreground">
                        Select an element on the canvas to view and edit its properties
                    </p>
                </div>
            </div>
        )
    }

    // Multi-select: show only alignment tools
    if (selectedElements.length > 1) {
        return (
            <div className="flex h-full flex-col border-l border-border bg-muted/20">
                <div className="border-b border-border px-3 py-2">
                    <h3 className="text-xs font-semibold text-foreground">Properties</h3>
                    <p className="text-[10px] text-muted-foreground">
                        {selectedElements.length} elements selected
                    </p>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-3">
                    {/* Align */}
                    <div>
                        <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Align
                        </h4>
                        <div className="flex flex-wrap gap-1">
                            <AlignButton icon={AlignStartHorizontal} title="Align left" onClick={() => alignElements('x', 'start')} />
                            <AlignButton icon={AlignCenterHorizontal} title="Align center H" onClick={() => alignElements('x', 'center')} />
                            <AlignButton icon={AlignEndHorizontal} title="Align right" onClick={() => alignElements('x', 'end')} />
                            <AlignButton icon={AlignStartVertical} title="Align top" onClick={() => alignElements('y', 'start')} />
                            <AlignButton icon={AlignCenterVertical} title="Align center V" onClick={() => alignElements('y', 'center')} />
                            <AlignButton icon={AlignEndVertical} title="Align bottom" onClick={() => alignElements('y', 'end')} />
                        </div>
                    </div>

                    {/* Distribute */}
                    {selectedElements.length >= 3 && (
                        <div>
                            <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Distribute
                            </h4>
                            <div className="flex gap-1">
                                <AlignButton icon={Columns3} title="Distribute horizontally" onClick={() => distributeElements('x')} />
                                <AlignButton icon={Rows3} title="Distribute vertically" onClick={() => distributeElements('y')} />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // Single selection: full property editor
    const el = selectedElement as Record<string, any>

    return (
        <div className="flex h-full flex-col border-l border-border bg-muted/20">
            <div className="border-b border-border px-3 py-2">
                <h3 className="text-xs font-semibold text-foreground">Properties</h3>
                <p className="text-[10px] text-muted-foreground">
                    {el.type} &middot; {el.id.slice(0, 8)}
                </p>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {/* Position */}
                <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Position
                    </h4>
                    <div className="space-y-1.5">
                        <PropertyField label="X" value={Math.round(el.x ?? 0)} type="number" onChange={(v) => handlePropertyChange('x', v)} />
                        <PropertyField label="Y" value={Math.round(el.y ?? 0)} type="number" onChange={(v) => handlePropertyChange('y', v)} />
                    </div>
                </div>

                {/* Size */}
                {el.width != null && (
                    <div>
                        <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Size
                        </h4>
                        <div className="space-y-1.5">
                            <PropertyField label="Width" value={Math.round(el.width)} type="number" onChange={(v) => handlePropertyChange('width', v)} />
                            <PropertyField label="Height" value={Math.round(el.height ?? 0)} type="number" onChange={(v) => handlePropertyChange('height', v)} />
                        </div>
                    </div>
                )}

                {/* Appearance */}
                <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Appearance
                    </h4>
                    <div className="space-y-1.5">
                        <PropertyField label="Stroke" value={el.strokeColor ?? '#000000'} type="color" onChange={(v) => handlePropertyChange('strokeColor', v)} />
                        <PropertyField label="Fill" value={el.backgroundColor ?? 'transparent'} type="color" onChange={(v) => handlePropertyChange('backgroundColor', v)} />
                        <PropertyField label="Opacity" value={el.opacity ?? 100} type="number" onChange={(v) => handlePropertyChange('opacity', v)} />
                        <PropertyField label="Stroke W" value={el.strokeWidth ?? 1} type="number" onChange={(v) => handlePropertyChange('strokeWidth', v)} />
                    </div>
                </div>

                {/* Stroke style */}
                <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Stroke Style
                    </h4>
                    <div className="flex gap-1">
                        {(['solid', 'dashed', 'dotted'] as const).map((style) => (
                            <button
                                key={style}
                                onClick={() => updateElementProperties(el.id, { strokeStyle: style } as any)}
                                className={`rounded border px-2 py-0.5 text-[10px] transition-colors ${
                                    el.strokeStyle === style
                                        ? 'border-foreground bg-foreground/[0.08] font-medium text-foreground'
                                        : 'border-border text-muted-foreground hover:bg-muted'
                                }`}
                            >
                                {style}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Roughness (hand-drawn vs sharp) */}
                <div>
                    <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Style
                    </h4>
                    <div className="flex gap-1">
                        {([
                            { value: 0, label: 'Sharp' },
                            { value: 1, label: 'Rough' },
                            { value: 2, label: 'Sketchy' },
                        ] as const).map(({ value, label }) => (
                            <button
                                key={value}
                                onClick={() => handlePropertyChange('roughness', value)}
                                className={`rounded border px-2 py-0.5 text-[10px] transition-colors ${
                                    (el.roughness ?? 1) === value
                                        ? 'border-foreground bg-foreground/[0.08] font-medium text-foreground'
                                        : 'border-border text-muted-foreground hover:bg-muted'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Text properties */}
                {el.type === 'text' && (
                    <div>
                        <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Text
                        </h4>
                        <div className="space-y-1.5">
                            <PropertyField label="Content" value={el.text ?? ''} onChange={(v) => handlePropertyChange('text', v)} />
                            <PropertyField label="Font Size" value={el.fontSize ?? 20} type="number" onChange={(v) => handlePropertyChange('fontSize', v)} />
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
