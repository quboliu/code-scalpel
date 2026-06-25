'use client'

import { LibraryBig, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { TEMPLATES, TEMPLATE_CATEGORIES, type DiagramTemplate, type TemplateCategory } from '../lib/templates'
import { ENGINE_REGISTRY, type RegisteredEngineId } from '../lib/engines/registry'

interface Props {
    currentEngine: RegisteredEngineId
    onInsert: (engine: RegisteredEngineId, code: string) => void
}

/** 引擎 ID → 顶部 thumbnail 渐变色调；与 TopToolbar / EngineSelector 配色保持一致家族。 */
const ENGINE_TINT: Record<RegisteredEngineId, string> = {
    mermaid: 'from-rose-100 to-rose-50',
    plantuml: 'from-sky-100 to-sky-50',
    graphviz: 'from-violet-100 to-violet-50',
    d2: 'from-emerald-100 to-emerald-50',
    markmap: 'from-fuchsia-100 to-fuchsia-50',
    excalidraw: 'from-neutral-100 to-neutral-50',
    drawio: 'from-slate-200 to-slate-50',
}

/** Templates browser modal —— 视觉对齐 ai-draw-nexus 的 Engine card grid（rounded-xl / soft border / 白底）。
 *  · backdrop 软化（black/30 + backdrop-blur）
 *  · 卡片：顶部彩色 thumbnail 区（引擎 icon）+ 名称 + 描述；去掉过去的代码预览块（噪点过多）
 *  · 选中态：右上角 dot；切换引擎时在角落用 micro chip 提示「会切到 X」
 */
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
                className="h-8 gap-1.5 rounded-full border-black/[0.08] bg-white text-xs hover:bg-neutral-50"
                onClick={() => setOpen(true)}
            >
                <LibraryBig className="h-3.5 w-3.5" />
                模板库 ({TEMPLATES.length})
            </Button>

            {open && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-6 backdrop-blur-sm"
                    onClick={() => setOpen(false)}
                >
                    <div
                        className="flex h-[80vh] w-[min(1040px,92vw)] flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white shadow-float"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between border-b border-black/[0.08] px-6 py-4">
                            <div className="flex items-start gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.08] bg-neutral-50 text-neutral-700">
                                    <Sparkles className="h-4 w-4" />
                                </div>
                                <div>
                                    <h2 className="text-base font-semibold leading-tight">模板库</h2>
                                    <p className="mt-0.5 text-xs text-neutral-500">
                                        点击任意模板，起始代码即注入当前项目
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                aria-label="关闭"
                                className="rounded-full p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex gap-1 overflow-x-auto border-b border-black/[0.08] px-5 py-2">
                            {TEMPLATE_CATEGORIES.map((c) => {
                                const count = TEMPLATES.filter((t) => t.category === c).length
                                const active = c === cat
                                return (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setCat(c)}
                                        className={cn(
                                            'whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition',
                                            active
                                                ? 'bg-primary text-primary-foreground'
                                                : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950',
                                        )}
                                    >
                                        {c}
                                        <span className={cn('ml-1 text-[10px]', active ? 'opacity-70' : 'opacity-60')}>
                                            {count}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>

                        <div className="flex-1 overflow-auto bg-neutral-50/70 px-5 py-5">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {TEMPLATES.filter((t) => t.category === cat).map((t) => {
                                    const adapter = ENGINE_REGISTRY[t.engine]
                                    const Icon = adapter?.icon
                                    const wouldSwitch = t.engine !== currentEngine
                                    return (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => pick(t)}
                                            className="group flex flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white text-left transition-colors hover:border-black/15 hover:bg-neutral-50"
                                        >
                                            <div
                                                className={cn(
                                                    'flex h-20 items-center justify-center bg-gradient-to-br',
                                                    ENGINE_TINT[t.engine],
                                                )}
                                            >
                                                {Icon ? (
                                                    <Icon className="h-7 w-7 text-foreground/70" />
                                                ) : (
                                                    <span className="text-xs font-medium uppercase tracking-wide text-foreground/60">
                                                        {t.engine}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-1 flex-col gap-1 px-3 py-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate text-sm font-medium">{t.name}</span>
                                                    <span className="flex-shrink-0 rounded-full border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-500">
                                                        {t.engine}
                                                    </span>
                                                </div>
                                                <p className="line-clamp-2 text-[11px] text-neutral-500">
                                                    {t.description}
                                                </p>
                                                {wouldSwitch ? (
                                                    <span className="mt-1 inline-flex w-fit items-center rounded-full border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 text-[10px] text-neutral-600">
                                                        将切换到 {adapter?.name}
                                                    </span>
                                                ) : null}
                                            </div>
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
