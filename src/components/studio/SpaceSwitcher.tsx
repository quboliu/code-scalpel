'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, ChevronsUpDown, Search, User } from 'lucide-react'

import { api, type Project } from '@/lib/api'
import { PERSONAL_SCOPE, sameScope, type StudioScope } from '@/lib/studio/scope'
import { useI18n } from '@/lib/i18n'

/* Studio 左树顶部的空间切换器（task 202607050629 需求②；v3 对标 Notion 工作区切换）。
   入口 = 单行紧凑：20px 方徽章 + 空间名 + 折叠符，幽灵 hover，不占第二行。
   下拉 = 当前空间头块（大徽章 + 名字 + 元信息 + 动作）→ 分隔 → 空间列表
   （我的空间置顶，项目空间带小徽章 + 语言角标 + 选中勾，>6 个出内联搜索）。
   徽章身份系统：我的空间 = 黑色方块 + User；项目 = 名字哈希确定性渐变 + 首字母。 */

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

const AVATAR_SIZES = {
    xs: 'h-5 w-5 rounded-[5px] text-[10px]',
    sm: 'h-[22px] w-[22px] rounded-md text-[11px]',
    lg: 'h-9 w-9 rounded-lg text-[15px]',
} as const

function SpaceAvatar({ scopeName, personal, size }: { scopeName: string; personal: boolean; size: keyof typeof AVATAR_SIZES }) {
    if (personal) {
        return (
            <span className={`flex flex-none items-center justify-center bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 ${AVATAR_SIZES[size]}`}>
                <User size={size === 'lg' ? 17 : 12} strokeWidth={2.2} />
            </span>
        )
    }
    const gradient = AVATAR_GRADIENTS[hashCode(scopeName) % AVATAR_GRADIENTS.length]
    return (
        <span className={`flex flex-none items-center justify-center bg-gradient-to-br font-semibold text-white ${gradient} ${AVATAR_SIZES[size]}`}>
            {projectInitial(scopeName)}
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

    const personal = scope.kind === 'personal'
    const currentProject = useMemo(
        () => (scope.kind === 'codeset' ? projects.find((p) => p.id === scope.projectId) : undefined),
        [scope, projects],
    )
    const currentName = personal
        ? zh
            ? '我的空间'
            : 'My space'
        : (scope.kind === 'codeset' && (scope.projectName || currentProject?.name)) || (scope.kind === 'codeset' ? scope.projectId.slice(0, 8) : '')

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
        <div ref={rootRef} className="relative px-2 pb-1">
            <button
                onClick={() => setOpen((v) => !v)}
                data-testid="space-switcher"
                className="group flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
                title={currentName}
            >
                <SpaceAvatar scopeName={currentName} personal={personal} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-gray-900 dark:text-gray-100">{currentName}</span>
                <ChevronsUpDown size={13} className="flex-none text-gray-300 transition-colors group-hover:text-gray-500" />
            </button>

            {open && (
                <div className="absolute left-2 right-2 z-30 mt-1 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/[0.08] dark:bg-gray-900 dark:ring-white/10">
                    {/* 当前空间头块 */}
                    <div className="px-3.5 pb-3 pt-3.5">
                        <div className="flex items-start gap-2.5">
                            <SpaceAvatar scopeName={currentName} personal={personal} size="lg" />
                            <div className="min-w-0 flex-1 pt-px">
                                <div className="truncate text-[13.5px] font-semibold leading-tight text-gray-900 dark:text-gray-100">{currentName}</div>
                                <div className="mt-0.5 text-[11px] text-gray-400">
                                    {personal
                                        ? zh
                                            ? '个人创作区 · 草稿不绑项目'
                                            : 'Personal drafts · unbound'
                                        : `${zh ? '项目空间' : 'Project space'}${currentProject?.language ? ` · ${currentProject.language}` : ''}`}
                                </div>
                            </div>
                        </div>
                        {!personal && scope.kind === 'codeset' && (
                            <div className="mt-2.5 flex gap-1.5">
                                <Link
                                    href={`/codesets/${scope.projectId}`}
                                    className="flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-[11.5px] font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300"
                                >
                                    <ArrowUpRight size={12} /> {zh ? '进入项目' : 'Open project'}
                                </Link>
                                <Link
                                    href={`/codesets/${scope.projectId}/space`}
                                    className="flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-[11.5px] font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300"
                                >
                                    {zh ? 'Space 页' : 'Space view'}
                                </Link>
                            </div>
                        )}
                    </div>

                    <div className="border-t border-gray-100 dark:border-gray-800" />

                    {/* 空间列表 */}
                    <button
                        onClick={() => pick(PERSONAL_SCOPE)}
                        className="flex w-full items-center gap-2 px-3.5 py-[7px] text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                        <SpaceAvatar scopeName="" personal size="xs" />
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-gray-800 dark:text-gray-200">
                            {zh ? '我的空间' : 'My space'}
                        </span>
                        {personal && <Check size={13} className="flex-none text-gray-900 dark:text-gray-100" strokeWidth={2.5} />}
                    </button>

                    <div className="px-3.5 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        {zh ? '项目空间' : 'Project spaces'}
                    </div>
                    {projects.length > 6 && (
                        <div className="mx-2.5 my-1 flex items-center gap-1.5 rounded-md bg-gray-50 px-2 py-1 dark:bg-gray-800">
                            <Search size={12} className="flex-none text-gray-400" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={zh ? '搜索项目...' : 'Search projects...'}
                                className="w-full bg-transparent text-[12px] text-gray-700 outline-none placeholder:text-gray-400 dark:text-gray-200"
                            />
                        </div>
                    )}
                    <div className="max-h-[264px] overflow-y-auto pb-1.5">
                        {loading ? (
                            <div className="px-3.5 py-2 text-[12px] text-gray-400">{zh ? '加载项目...' : 'Loading projects...'}</div>
                        ) : filtered.length === 0 ? (
                            <div className="px-3.5 py-2 text-[12px] text-gray-400">
                                {query ? (zh ? '没有匹配的项目' : 'No matching projects') : zh ? '暂无项目' : 'No projects yet'}
                            </div>
                        ) : (
                            filtered.map((project) => {
                                const active = scope.kind === 'codeset' && scope.projectId === project.id
                                return (
                                    <button
                                        key={project.id}
                                        onClick={() => pick({ kind: 'codeset', projectId: project.id, projectName: project.name })}
                                        className="flex w-full items-center gap-2 px-3.5 py-[7px] text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800"
                                    >
                                        <SpaceAvatar scopeName={project.name} personal={false} size="xs" />
                                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-gray-800 dark:text-gray-200">
                                            {project.name}
                                        </span>
                                        {project.language ? (
                                            <span className="flex-none font-mono text-[10px] text-gray-300">{project.language}</span>
                                        ) : null}
                                        {active && <Check size={13} className="flex-none text-gray-900 dark:text-gray-100" strokeWidth={2.5} />}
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
