'use client'

import { useState } from 'react'
import { ArrowLeft, Check, ChevronDown, GitFork, Plus, Save, Sparkles } from 'lucide-react'
import { type DiagramParadigmListItem, type DiagramParadigmVersion } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EngineBadge, ENGINES } from './EngineBadge'

export function SaveBadgeDP({ isNew, dirty, saving }: { isNew: boolean; dirty: boolean; saving: boolean }) {
    if (saving) return <Badge variant="warning" className="shrink-0">保存中</Badge>
    if (isNew) return <Badge variant="outline" className="shrink-0">未保存</Badge>
    return <Badge variant={dirty ? 'warning' : 'success'} className="shrink-0">{dirty ? '未保存' : '已保存'}</Badge>
}

export function DiagramParadigmWorkbenchHeader({
    title,
    isNew,
    name,
    onNameChange,
    engine,
    onEngineChange,
    templateEngine,
    dirty,
    savePending,
    onBack,
    paradigms,
    paradigmId,
    onOpenParadigm,
    versions,
    selectedVersionId,
    onSwitchVersion,
    defaultVersionId,
    onSetDefault,
    settingDefault,
    setDefaultOnSave,
    onSetDefaultOnSaveChange,
    onSave,
    railOpen,
    onToggleRail,
}: {
    title: string
    isNew: boolean
    name: string
    onNameChange: (name: string) => void
    engine: string
    onEngineChange: (engine: string) => void
    templateEngine?: string
    dirty: boolean
    savePending: boolean
    onBack: () => void
    paradigms: DiagramParadigmListItem[]
    paradigmId: string | null
    onOpenParadigm: (id: string | null) => void
    versions: DiagramParadigmVersion[]
    selectedVersionId: string | null
    onSwitchVersion: (id: string) => void
    defaultVersionId?: string | null
    onSetDefault: (id: string) => void
    settingDefault: boolean
    setDefaultOnSave: boolean
    onSetDefaultOnSaveChange: (value: boolean) => void
    onSave: () => void
    railOpen: boolean
    onToggleRail: () => void
}) {
    const [switcherOpen, setSwitcherOpen] = useState(false)

    return (
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-black/[0.08] px-4">
            <div className="flex min-w-0 items-center gap-2">
                <button
                    type="button"
                    onClick={onBack}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                >
                    <ArrowLeft className="h-4 w-4" />
                    返回
                </button>
                <div className="h-5 w-px shrink-0 bg-black/10" />
                {/* 范式切换器 */}
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setSwitcherOpen((v) => !v)}
                        onBlur={() => setTimeout(() => setSwitcherOpen(false), 150)}
                        className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                    >
                        <span className="truncate">{title}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400" />
                    </button>
                    {switcherOpen && (
                        <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-lg">
                            <button
                                type="button"
                                onMouseDown={(e) => { e.preventDefault(); setSwitcherOpen(false); onOpenParadigm(null) }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-blue-700 hover:bg-blue-50"
                            >
                                <Plus className="h-4 w-4" />
                                新建图范式
                            </button>
                            <div className="my-1 border-t border-black/[0.06]" />
                            <div className="max-h-72 overflow-auto">
                                {paradigms.map((p) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onMouseDown={(e) => { e.preventDefault(); setSwitcherOpen(false); onOpenParadigm(p.id) }}
                                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 ${p.id === paradigmId ? 'text-blue-700' : 'text-neutral-700'}`}
                                    >
                                        <GitFork className="h-3.5 w-3.5 shrink-0" />
                                        <span className="flex-1 truncate">{p.name}</span>
                                        <EngineBadge engine={p.engine} />
                                        {p.id === paradigmId && <Check className="h-3.5 w-3.5 text-blue-600" />}
                                    </button>
                                ))}
                                {paradigms.length === 0 && (
                                    <p className="px-3 py-2 text-xs text-neutral-400">暂无图范式</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
                {/* 新建时：填写名称 + 选引擎 */}
                {isNew && (
                    <>
                        <Input
                            value={name}
                            onChange={(e) => onNameChange(e.target.value)}
                            placeholder="图范式名称"
                            className="h-8 w-[160px] shrink border-transparent bg-transparent px-2 text-sm font-medium text-neutral-800 shadow-none hover:bg-neutral-50 focus-visible:border-input"
                        />
                        <select
                            value={engine}
                            onChange={(e) => onEngineChange(e.target.value)}
                            className="h-8 rounded-md border border-border/60 bg-background px-2 text-xs text-neutral-700 focus:outline-none"
                        >
                            {ENGINES.map((eng) => (
                                <option key={eng} value={eng}>{eng}</option>
                            ))}
                        </select>
                    </>
                )}
                {!isNew && templateEngine && <EngineBadge engine={templateEngine} />}
                <SaveBadgeDP isNew={isNew} dirty={dirty} saving={savePending} />
            </div>

            <div className="flex items-center gap-2">
                {/* 版本选择器（编辑现有范式时） */}
                {!isNew && versions.length > 0 && (
                    <div className="flex items-center gap-1.5">
                        <select
                            value={selectedVersionId ?? ''}
                            onChange={(e) => onSwitchVersion(e.target.value)}
                            className="h-8 w-[120px] rounded-md border border-border/60 bg-background px-2 py-1 text-xs focus:outline-none"
                            aria-label="版本"
                        >
                            {versions.map((v) => (
                                <option key={v.id} value={v.id}>
                                    v{v.version_no}
                                    {defaultVersionId === v.id ? ' 默认' : ''}
                                </option>
                            ))}
                        </select>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!selectedVersionId || defaultVersionId === selectedVersionId || settingDefault}
                            isLoading={settingDefault}
                            onClick={() => selectedVersionId && onSetDefault(selectedVersionId)}
                        >
                            设默认
                        </Button>
                    </div>
                )}
                {!isNew && (
                    <label className="hidden h-8 items-center gap-1.5 rounded-md border border-black/10 px-2 text-xs text-neutral-500 lg:inline-flex">
                        <input
                            type="checkbox"
                            checked={setDefaultOnSave}
                            onChange={(e) => onSetDefaultOnSaveChange(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-border"
                        />
                        保存后设默认
                    </label>
                )}
                <Button
                    type="button"
                    size="sm"
                    onClick={onSave}
                    isLoading={savePending}
                    disabled={!title.trim() || savePending}
                    className="gap-1.5"
                >
                    <Save className="h-3.5 w-3.5" />
                    {isNew ? '创建' : '保存'}
                </Button>
                <button
                    type="button"
                    onClick={onToggleRail}
                    title="蒸馏工作室"
                    className={
                        railOpen
                            ? 'inline-flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-700'
                            : 'inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100'
                    }
                >
                    <Sparkles className="h-4 w-4" />
                </button>
            </div>
        </header>
    )
}
