'use client'

import { useState } from 'react'
import {
    ArrowLeft,
    BookOpen,
    Check,
    ChevronDown,
    FileText,
    Plus,
    Save,
    Sparkles,
} from 'lucide-react'
import { type ParadigmListItem, type ParadigmVersion } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

export function SaveBadge({
    isNew,
    dirty,
    saving,
}: {
    isNew: boolean
    dirty: boolean
    saving: boolean
}) {
    if (saving) return <Badge variant="warning" className="shrink-0">保存中</Badge>
    if (isNew) return <Badge variant="outline" className="shrink-0">未保存</Badge>
    return <Badge variant={dirty ? 'warning' : 'success'} className="shrink-0">{dirty ? '未保存' : '已保存'}</Badge>
}

export function ParadigmWorkbenchHeader({
    title,
    isNew,
    name,
    onNameChange,
    dirty,
    savePending,
    onBack,
    paradigms,
    templateId,
    onOpenTemplate,
    versions,
    selectedVersionId,
    onSwitchVersion,
    defaultVersionId,
    onSetDefault,
    settingDefault,
    boundCount,
    onOpenBoundDrawer,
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
    dirty: boolean
    savePending: boolean
    onBack: () => void
    paradigms: ParadigmListItem[]
    templateId: string | null
    onOpenTemplate: (id: string | null) => void
    versions: ParadigmVersion[]
    selectedVersionId: string | null
    onSwitchVersion: (id: string) => void
    defaultVersionId?: string | null
    onSetDefault: (id: string) => void
    settingDefault: boolean
    boundCount: number
    onOpenBoundDrawer: () => void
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
                    title="返回画廊"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                >
                    <ArrowLeft className="h-4 w-4" />
                    返回
                </button>
                <div className="h-5 w-px shrink-0 bg-black/10" />
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setSwitcherOpen((value) => !value)}
                        onBlur={() => setTimeout(() => setSwitcherOpen(false), 150)}
                        className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                    >
                        <span className="truncate">{title}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400" />
                    </button>
                    {switcherOpen ? (
                        <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-lg">
                            <button
                                type="button"
                                onMouseDown={(event) => {
                                    event.preventDefault()
                                    setSwitcherOpen(false)
                                    onOpenTemplate(null)
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-blue-700 hover:bg-blue-50"
                            >
                                <Plus className="h-4 w-4" />
                                新建范式
                            </button>
                            <div className="my-1 border-t border-black/[0.06]" />
                            <div className="max-h-72 overflow-auto">
                                {paradigms.map((paradigm) => (
                                    <button
                                        key={paradigm.id}
                                        type="button"
                                        onMouseDown={(event) => {
                                            event.preventDefault()
                                            setSwitcherOpen(false)
                                            onOpenTemplate(paradigm.id)
                                        }}
                                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 ${paradigm.id === templateId ? 'text-blue-700' : 'text-neutral-700'}`}
                                    >
                                        <FileText className="h-3.5 w-3.5 shrink-0" />
                                        <span className="flex-1 truncate" title={paradigm.name}>{paradigm.name}</span>
                                        {paradigm.id === templateId ? <Check className="h-3.5 w-3.5 text-blue-600" /> : null}
                                    </button>
                                ))}
                                {paradigms.length === 0 ? (
                                    <p className="px-3 py-2 text-xs text-neutral-400">暂无范式</p>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                </div>
                {isNew ? (
                    <Input
                        value={name}
                        onChange={(event) => onNameChange(event.target.value)}
                        placeholder="范式名称"
                        className="h-8 w-[180px] shrink border-transparent bg-transparent px-2 text-sm font-medium text-neutral-800 shadow-none hover:bg-neutral-50 focus-visible:border-input"
                    />
                ) : null}
                <SaveBadge isNew={isNew} dirty={dirty} saving={savePending} />
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                {!isNew && versions.length > 0 ? (
                    <div className="flex items-center gap-1.5">
                        <Select
                            value={selectedVersionId ?? ''}
                            onChange={(event) => onSwitchVersion(event.target.value)}
                            className="h-8 w-[120px] rounded-md py-1 text-xs"
                            aria-label="版本"
                        >
                            {versions.map((version) => (
                                <option key={version.id} value={version.id}>
                                    v{version.version_no}
                                    {defaultVersionId === version.id ? ' 默认' : ''}
                                </option>
                            ))}
                        </Select>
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
                ) : null}
                {!isNew ? (
                    <button
                        type="button"
                        onClick={onOpenBoundDrawer}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-black/10 px-2.5 text-xs text-neutral-600 hover:bg-neutral-50"
                    >
                        <BookOpen className="h-3.5 w-3.5" />
                        绑定文档 {boundCount}
                    </button>
                ) : null}
                {!isNew ? (
                    <label className="hidden h-8 items-center gap-1.5 rounded-md border border-black/10 px-2 text-xs text-neutral-500 lg:inline-flex">
                        <input
                            type="checkbox"
                            checked={setDefaultOnSave}
                            onChange={(event) => onSetDefaultOnSaveChange(event.target.checked)}
                            className="h-3.5 w-3.5 rounded border-border"
                        />
                        保存后设默认
                    </label>
                ) : null}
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
                    title="AI 蒸馏对话"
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
