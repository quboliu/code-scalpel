'use client'

import { LibraryBig, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { TEMPLATES, TEMPLATE_CATEGORIES, type DiagramTemplate, type TemplateCategory } from '../lib/templates'
import { ENGINE_REGISTRY, type RegisteredEngineId } from '../lib/engines/registry'

interface Props {
    currentEngine: RegisteredEngineId
    onInsert: (engine: RegisteredEngineId, code: string) => void
}

export function DiagramLibrary({ currentEngine, onInsert }: Props) {
    const [open, setOpen] = useState(false)
    const [cat, setCat] = useState<TemplateCategory>('流程类')

    function pick(t: DiagramTemplate) {
        onInsert(t.engine, t.code)
        setOpen(false)
    }

    return (
        <>
            <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs"
                onClick={() => setOpen(true)}
            >
                <LibraryBig className="h-3.5 w-3.5" />
                模板库 ({TEMPLATES.length})
            </Button>

            {open && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6"
                    onClick={() => setOpen(false)}
                >
                    <div
                        className="flex h-[80vh] w-[min(960px,90vw)] flex-col rounded-lg border border-border bg-background shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* header */}
                        <div className="flex items-center justify-between border-b border-border px-4 py-3">
                            <div className="flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-primary" />
                                <h2 className="text-sm font-medium">模板库</h2>
                                <span className="text-xs text-muted-foreground">
                                    点击注入起始代码到当前项目
                                </span>
                            </div>
                            <Button size="sm" variant="ghost" onClick={() => setOpen(false)} className="h-7">
                                ✕
                            </Button>
                        </div>

                        {/* category tabs */}
                        <div className="flex gap-1 border-b border-border px-3 py-1.5 overflow-x-auto">
                            {TEMPLATE_CATEGORIES.map((c) => (
                                <button
                                    key={c}
                                    onClick={() => setCat(c)}
                                    className={cn(
                                        'whitespace-nowrap rounded px-2.5 py-1 text-xs transition-colors',
                                        c === cat
                                            ? 'bg-primary text-primary-foreground'
                                            : 'text-muted-foreground hover:bg-muted',
                                    )}
                                >
                                    {c} ({TEMPLATES.filter((t) => t.category === c).length})
                                </button>
                            ))}
                        </div>

                        {/* grid */}
                        <div className="flex-1 overflow-auto p-4">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {TEMPLATES.filter((t) => t.category === cat).map((t) => {
                                    const adapter = ENGINE_REGISTRY[t.engine]
                                    const Icon = adapter?.icon
                                    const wouldSwitch = t.engine !== currentEngine
                                    return (
                                        <button
                                            key={t.id}
                                            onClick={() => pick(t)}
                                            className="group flex flex-col gap-2 rounded-lg border border-border bg-card p-3 text-left transition-all hover:border-primary/50 hover:shadow-sm"
                                        >
                                            <div className="flex items-center gap-2">
                                                {Icon && <Icon className="h-4 w-4 text-muted-foreground" />}
                                                <span className="text-sm font-medium">{t.name}</span>
                                                {wouldSwitch && (
                                                    <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                        切到 {adapter?.name}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">{t.description}</p>
                                            <pre className="mt-1 max-h-24 overflow-hidden rounded bg-muted/50 p-2 text-[10px] leading-tight text-muted-foreground">
                                                {t.code.split('\n').slice(0, 6).join('\n')}
                                                {t.code.split('\n').length > 6 && '\n  ...'}
                                            </pre>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
