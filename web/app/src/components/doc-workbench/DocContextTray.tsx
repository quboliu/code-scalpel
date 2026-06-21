'use client'

import { useEffect, useRef, useState } from 'react'
import { AtSign, FileText, FolderGit2, Loader2, Workflow, X, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

/**
 * @ 上下文托盘（S-4）。
 *
 * 统一的 @ 机制把创作上下文挂进对话，分类区分角色：
 *   - @项目：源代码库，供 agent 取证（→ source_project_ids）
 *   - @模板：文档骨架，定结构（→ document_template_version_id）
 *   - @图集：图表集合，经 plan_json.diagram_set_ids 路由到后端插入图块
 *
 * 解决 codex 复审 + S-3 观察的「无源上下文 → agent 产出 meta 报告」问题。
 */

export interface DocContextValue {
    projects: Array<{ id: string; name: string }>
    diagramSets: Array<{ id: string; name: string }>
    template: { id: string; name: string } | null
}

export interface DocContextTrayProps {
    value: DocContextValue
    onChange: (next: DocContextValue) => void
}

interface PickerData {
    projects: Array<{ id: string; name: string }>
    diagramSets: Array<{ id: string; name: string }>
    templates: Array<{ id: string; name: string }>
}

export function DocContextTray({ value, onChange }: DocContextTrayProps) {
    const { t } = useI18n()
    const [open, setOpen] = useState(false)
    const [data, setData] = useState<PickerData | null>(null)
    const [loading, setLoading] = useState(false)
    const [err, setErr] = useState<string | null>(null)
    const boxRef = useRef<HTMLDivElement | null>(null)
    const mounted = useRef(true)
    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])

    // 点击外部关闭
    useEffect(() => {
        if (!open) return
        const onDoc = (e: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
        }
        document.addEventListener('mousedown', onDoc)
        return () => document.removeEventListener('mousedown', onDoc)
    }, [open])

    // 首次打开拉取列表（err 入 guard，避免失败后 finally 触发 effect 死循环重试）
    useEffect(() => {
        if (!open || data || loading || err) return
        setLoading(true)
        ;(async () => {
            try {
                const [proj, tpl, diagramSets] = await Promise.all([
                    // page_size 100 + include_public，与主页面一致，避免漏项目/公共项目
                    api.projects.list({ page_size: 100, include_public: true }),
                    api.docCreation.listTemplates(),
                    api.diagramSets.list({ page_size: 100 }),
                ])
                if (!mounted.current) return
                setData({
                    projects: proj.projects.map((p) => ({ id: p.id, name: p.name })),
                    diagramSets: diagramSets.items.map((it) => ({ id: it.id, name: it.name })),
                    templates: tpl.templates.map((t) => ({
                        id: t.id,
                        name: `${t.template_name} v${t.version_no}`,
                    })),
                })
            } catch (e) {
                if (mounted.current) setErr(e instanceof Error ? e.message : String(e))
            } finally {
                if (mounted.current) setLoading(false)
            }
        })()
    }, [open, data, loading, err])

    const toggleProject = (p: { id: string; name: string }) => {
        const exists = value.projects.some((x) => x.id === p.id)
        onChange({
            ...value,
            projects: exists ? value.projects.filter((x) => x.id !== p.id) : [...value.projects, p],
        })
    }
    const toggleDiagramSet = (d: { id: string; name: string }) => {
        const exists = value.diagramSets.some((x) => x.id === d.id)
        onChange({
            ...value,
            diagramSets: exists ? value.diagramSets.filter((x) => x.id !== d.id) : [...value.diagramSets, d],
        })
    }
    const pickTemplate = (t: { id: string; name: string }) => {
        onChange({ ...value, template: value.template?.id === t.id ? null : t })
    }

    const hasChips = value.projects.length > 0 || value.diagramSets.length > 0 || value.template

    return (
        <div ref={boxRef} className="relative">
            {hasChips && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                    {value.projects.map((p) => (
                        <Chip key={p.id} icon={FolderGit2} label={p.name} onRemove={() => toggleProject(p)} tone="sky" />
                    ))}
                    {value.diagramSets.map((d) => (
                        <Chip key={d.id} icon={Workflow} label={d.name} onRemove={() => toggleDiagramSet(d)} tone="neutral" />
                    ))}
                    {value.template && (
                        <Chip
                            icon={FileText}
                            label={value.template.name}
                            onRemove={() => onChange({ ...value, template: null })}
                            tone="violet"
                        />
                    )}
                </div>
            )}

            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-black/10 px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-50"
            >
                <AtSign className="h-3.5 w-3.5" />
                {t('workbench.doc.context.title')}
            </button>

            {open && (
                <div className="absolute bottom-full left-0 z-20 mb-2 w-72 overflow-hidden rounded-xl border border-black/10 bg-white shadow-lg">
                    {loading && (
                        <div className="flex items-center gap-2 px-3 py-4 text-sm text-neutral-400">
                            <Loader2 className="h-4 w-4 animate-spin" /> {t('workbench.doc.context.loading')}
                        </div>
                    )}
                    {err && (
                        <div className="px-3 py-4 text-sm text-rose-600">
                            {t('workbench.doc.context.loadFailed')}{err}
                            <button
                                type="button"
                                onClick={() => setErr(null)}
                                className="ml-2 rounded border border-rose-200 px-2 py-0.5 text-xs hover:bg-rose-50"
                            >
                                {t('common.retry')}
                            </button>
                        </div>
                    )}
                    {data && (
                        <div className="max-h-72 overflow-auto py-1">
                            <Section title={t('workbench.doc.context.projects')} />
                            {data.projects.length === 0 && <Empty />}
                            {data.projects.map((p) => (
                                <Row
                                    key={p.id}
                                    icon={FolderGit2}
                                    label={p.name}
                                    active={value.projects.some((x) => x.id === p.id)}
                                    onClick={() => toggleProject(p)}
                                />
                            ))}
                            <Section title={t('workbench.doc.context.diagrams')} />
                            {data.diagramSets.length === 0 && <Empty />}
                            {data.diagramSets.map((d) => (
                                <Row
                                    key={d.id}
                                    icon={Workflow}
                                    label={d.name}
                                    active={value.diagramSets.some((x) => x.id === d.id)}
                                    onClick={() => toggleDiagramSet(d)}
                                />
                            ))}
                            <Section title={t('workbench.doc.context.templates')} />
                            {data.templates.length === 0 && <Empty />}
                            {data.templates.map((t) => (
                                <Row
                                    key={t.id}
                                    icon={FileText}
                                    label={t.name}
                                    active={value.template?.id === t.id}
                                    onClick={() => pickTemplate(t)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

function Chip({
    icon: Icon,
    label,
    onRemove,
    tone,
}: {
    icon: LucideIcon
    label: string
    onRemove: () => void
    tone: 'sky' | 'violet' | 'neutral'
}) {
    const cls =
        tone === 'sky'
            ? 'border-sky-200 bg-sky-50 text-sky-700'
            : tone === 'neutral'
              ? 'border-black/[0.08] bg-neutral-50 text-neutral-700'
              : 'border-violet-200 bg-violet-50 text-violet-700'
    return (
        <span className={`inline-flex max-w-[160px] items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${cls}`}>
            <Icon className="h-3 w-3 shrink-0" />
            <span className="truncate" title={label}>{label}</span>
            <button type="button" onClick={onRemove} className="shrink-0 opacity-60 hover:opacity-100">
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}

function Section({ title }: { title: string }) {
    return <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-neutral-400">{title}</div>
}
function Empty() {
    const { t } = useI18n()
    return <div className="px-3 py-1 text-xs text-neutral-300">{t('workbench.doc.context.empty')}</div>
}
function Row({
    icon: Icon,
    label,
    active,
    onClick,
}: {
    icon: LucideIcon
    label: string
    active: boolean
    onClick: () => void
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 ${active ? 'text-blue-700' : 'text-neutral-700'}`}
        >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="flex-1 truncate" title={label}>{label}</span>
            {active && <span className="text-xs text-blue-600">✓</span>}
        </button>
    )
}

export default DocContextTray
