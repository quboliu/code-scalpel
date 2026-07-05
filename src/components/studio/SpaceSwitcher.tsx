'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronsUpDown, Search, User } from 'lucide-react'

import { api, type Project } from '@/lib/api'
import { PERSONAL_SCOPE, sameScope, type StudioScope } from '@/lib/studio/scope'
import { useI18n } from '@/lib/i18n'

/* Studio 左树顶部的空间切换器（task 202607050629 需求②；202607052110 重设计）。
   设计语言：工作区上下文头，不是表单下拉——
   - 彩色空间徽章承载身份：我的空间 = 黑色圆角方块 + User 图标（黑只上组件）；
     项目空间 = 项目名确定性渐变 + 仓库名首字母。
   - 行本体是幽灵按钮（无边框，hover 才显底），名字 13px 半粗单行，
     类型徽标以小字点缀而非第二行大标签。
   - 下拉是 elevated 菜单（shadow-xl + ring），「我的空间 / 项目空间」分组，
     项目多于 6 个时带内联搜索。 */

const AVATAR_GRADIENTS = [
    'from-blue-500 to-indigo-500',
    'from-emerald-500 to-teal-500',
    'from-violet-500 to-purple-500',
    'from-amber-500 to-orange-500',
    'from-rose-500 to-pink-500',
    'from-cyan-500 to-sky-500',
]

function hashCode(text: string): number {
    let h = 0
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
    return Math.abs(h)
}

function projectInitial(name: string): string {
    const tail = name.includes('/') ? name.slice(name.lastIndexOf('/') + 1) : name
    return (tail.trim()[0] || '?').toUpperCase()
}

function ProjectAvatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
    const gradient = AVATAR_GRADIENTS[hashCode(name) % AVATAR_GRADIENTS.length]
    const box = size === 'md' ? 'h-7 w-7 rounded-lg text-[12px]' : 'h-5 w-5 rounded-md text-[10px]'
    return (
        <span className={`flex flex-none items-center justify-center bg-gradient-to-br font-semibold text-white ${gradient} ${box}`}>
            {projectInitial(name)}
        </span>
    )
}

function PersonalAvatar({ size = 'md' }: { size?: 'sm' | 'md' }) {
    const box = size === 'md' ? 'h-7 w-7 rounded-lg' : 'h-5 w-5 rounded-md'
    return (
        <span className={`flex flex-none items-center justify-center bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 ${box}`}>
            <User size={size === 'md' ? 14 : 11} strokeWidth={2.2} />
        </span>
    )
}

export default function SpaceSwitcher({
    scope,
    onChange,
}: {
    scope: StudioScope
    onChange: (scope: StudioScope) => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const [open, setOpen] = useState(false)
    const [projects, setProjects] = useState<Project[]>([])
    const [loading, setLoading] = useState(false)
    const [query, setQuery] = useState('')
    const rootRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        let alive = true
        setLoading(true)
        api.projects
            .listAll()
            .then((list) => {
                if (alive) setProjects(list.projects ?? [])
            })
            .catch(() => {
                if (alive) setProjects([])
            })
            .finally(() => {
                if (alive) setLoading(false)
            })
        return () => {
            alive = false
        }
    }, [])

    useEffect(() => {
        if (!open) return
        setQuery('')
        const close = (event: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
        }
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false)
        }
        window.addEventListener('mousedown', close)
        window.addEventListener('keydown', onKey)
        return () => {
            window.removeEventListener('mousedown', close)
            window.removeEventListener('keydown', onKey)
        }
    }, [open])

    const currentName = useMemo(() => {
        if (scope.kind === 'personal') return zh ? '我的空间' : 'My space'
        return scope.projectName || projects.find((p) => p.id === scope.projectId)?.name || scope.projectId.slice(0, 8)
    }, [scope, projects, zh])

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        if (!q) return projects
        return projects.filter((p) => p.name.toLowerCase().includes(q))
    }, [projects, query])

    const pick = (next: StudioScope) => {
        setOpen(false)
        if (!sameScope(next, scope)) onChange(next)
    }

    return (
        <div ref={rootRef} className="relative px-2 pb-1.5">
            <button
                onClick={() => setOpen((v) => !v)}
                data-testid="space-switcher"
                className="group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
                title={currentName}
            >
                {scope.kind === 'personal' ? <PersonalAvatar /> : <ProjectAvatar name={currentName} />}
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-gray-900 dark:text-gray-100">{currentName}</span>
                    </span>
                    <span className="block text-[11px] leading-tight text-gray-400">
                        {scope.kind === 'personal' ? (zh ? '个人创作区' : 'Personal drafts') : (zh ? '项目空间' : 'Project space')}
                    </span>
                </span>
                <ChevronsUpDown size={14} className="flex-none text-gray-300 transition-colors group-hover:text-gray-500" />
            </button>

            {open && (
                <div className="absolute left-2 right-2 z-30 mt-1 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/[0.08] dark:bg-gray-900 dark:ring-white/10">
                    <button
                        onClick={() => pick(PERSONAL_SCOPE)}
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                        <PersonalAvatar size="sm" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-medium text-gray-900 dark:text-gray-100">
                                {zh ? '我的空间' : 'My space'}
                            </span>
                            <span className="block text-[10.5px] text-gray-400">{zh ? '个人草稿 · 不绑项目' : 'Personal drafts'}</span>
                        </span>
                        {scope.kind === 'personal' && <Check size={14} className="flex-none text-gray-900 dark:text-gray-100" />}
                    </button>

                    <div className="border-t border-gray-100 px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:border-gray-800">
                        {zh ? '项目空间' : 'Project spaces'}
                    </div>
                    {projects.length > 6 && (
                        <div className="mx-2.5 mb-1.5 flex items-center gap-1.5 rounded-md bg-gray-50 px-2 py-1 dark:bg-gray-800">
                            <Search size={12} className="flex-none text-gray-400" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={zh ? '搜索项目...' : 'Search projects...'}
                                className="w-full bg-transparent text-[12px] text-gray-700 outline-none placeholder:text-gray-400 dark:text-gray-200"
                            />
                        </div>
                    )}
                    <div className="max-h-[280px] overflow-y-auto pb-1">
                        {loading ? (
                            <div className="px-3 py-2.5 text-[12px] text-gray-400">{zh ? '加载项目...' : 'Loading projects...'}</div>
                        ) : filtered.length === 0 ? (
                            <div className="px-3 py-2.5 text-[12px] text-gray-400">
                                {query ? (zh ? '没有匹配的项目' : 'No matching projects') : zh ? '暂无项目' : 'No projects yet'}
                            </div>
                        ) : (
                            filtered.map((project) => {
                                const active = scope.kind === 'codeset' && scope.projectId === project.id
                                return (
                                    <button
                                        key={project.id}
                                        onClick={() => pick({ kind: 'codeset', projectId: project.id, projectName: project.name })}
                                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800"
                                    >
                                        <ProjectAvatar name={project.name} size="sm" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[12.5px] font-medium text-gray-900 dark:text-gray-100">{project.name}</span>
                                            {project.language ? (
                                                <span className="block text-[10.5px] text-gray-400">{project.language}</span>
                                            ) : null}
                                        </span>
                                        {active && <Check size={14} className="flex-none text-gray-900 dark:text-gray-100" />}
                                    </button>
                                )
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
