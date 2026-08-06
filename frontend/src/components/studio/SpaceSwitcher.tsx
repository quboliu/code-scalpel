'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, ChevronsUpDown, Search, User } from 'lucide-react'

import { api, type Project } from '@/lib/api'
import { PERSONAL_SCOPE, sameScope, type StudioScope } from '@/lib/studio/scope'
import { useI18n } from '@/lib/i18n'
import { Avatar } from '@/components/Avatar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { AVATAR_CHANGED_EVENT, DEFAULT_AVATAR_STYLE, getAvatarStyle, type AvatarStyle } from '@/lib/avatar'
import { langColor } from '@/lib/lang-color'
import { langIcon } from '@/lib/lang-icon'
import { useAuthStore } from '@/stores/useAuthStore'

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

const AVATAR_PX = { xs: 20, lg: 36 } as const
const TILE_CLS = {
    xs: 'h-5 w-5 rounded-[5px]',
    lg: 'h-9 w-9 rounded-lg',
} as const

// 语言标识符缩写（linguist 官方色打底）；未收录语言取前两位。
const LANG_ABBREV: Record<string, string> = {
    cpp: 'C++', 'c++': 'C++', c: 'C', 'c#': 'C#', csharp: 'C#',
    python: 'Py', go: 'Go', rust: 'Rs', java: 'Ja',
    typescript: 'TS', javascript: 'JS', ruby: 'Rb', php: 'PHP',
    swift: 'Sw', kotlin: 'Kt', shell: 'Sh', bash: 'Sh',
    html: '<>', css: 'CSS', vue: 'Vue', scala: 'Sc', dart: 'Da', polyglot: '多',
}

function langAbbrev(lang: string): string {
    const known = LANG_ABBREV[lang.toLowerCase()]
    if (known) return known
    return (lang[0]?.toUpperCase() || '?') + (lang[1] || '')
}

/** linguist 色亮度判文字用深还是浅（JS 黄、Rust 杏色等浅底配深字）。 */
function tileTextColor(hex: string): string {
    const n = parseInt(hex.replace('#', ''), 16)
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#1f2937' : '#ffffff'
}

/** 空间徽章：我的空间 = 用户本人头像（与顶栏一模一样，后续接自定义空间头像）；
    项目空间 = 语言标识符 tile（linguist 官方色 + 缩写），无语言信息回退渐变首字母。 */
function SpaceAvatar({
    scopeName,
    language,
    personal,
    size,
    userEmail,
    avatarStyle,
}: {
    scopeName: string
    language?: string
    personal: boolean
    size: keyof typeof TILE_CLS
    userEmail?: string
    avatarStyle?: AvatarStyle
}) {
    if (personal) {
        if (userEmail) {
            return <Avatar email={userEmail} style={avatarStyle ?? DEFAULT_AVATAR_STYLE} size={AVATAR_PX[size]} />
        }
        return (
            <span className={`flex flex-none items-center justify-center bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 ${TILE_CLS[size]}`}>
                <User size={size === 'lg' ? 17 : 12} strokeWidth={2.2} />
            </span>
        )
    }
    if (language) {
        // 优先语言官方 logo（与 codesets 筛选栏同源资产）；未收录语言回退
        // linguist 色 + 缩写 tile。
        const icon = langIcon(language)
        if (icon) {
            return (
                <span className={`flex flex-none items-center justify-center bg-white ring-1 ring-black/[0.08] dark:bg-gray-800 dark:ring-white/10 ${TILE_CLS[size]}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={icon.src}
                        alt={language}
                        width={size === 'lg' ? 22 : 13}
                        height={size === 'lg' ? 22 : 13}
                        className={icon.invertDark ? 'dark:invert' : undefined}
                    />
                </span>
            )
        }
        const bg = langColor(language)
        return (
            <span
                className={`flex flex-none items-center justify-center font-bold ${TILE_CLS[size]} ${size === 'lg' ? 'text-[13px]' : 'text-[8.5px]'}`}
                style={{ backgroundColor: bg, color: tileTextColor(bg) }}
            >
                {langAbbrev(language)}
            </span>
        )
    }
    const gradient = AVATAR_GRADIENTS[hashCode(scopeName) % AVATAR_GRADIENTS.length]
    return (
        <span className={`flex flex-none items-center justify-center bg-gradient-to-br font-semibold text-white ${TILE_CLS[size]} ${size === 'lg' ? 'text-[15px]' : 'text-[10px]'}`}>
            {projectInitial(scopeName)}
        </span>
    )
}

/** 语言名标签：linguist 色 8% 底 + 同色文字，替代原先的透明灰。 */
function LangChip({ language }: { language?: string }) {
    if (!language) return null
    const color = langColor(language)
    return (
        <span
            className="flex-none rounded px-1.5 py-px text-[10px] font-semibold"
            style={{ color, backgroundColor: `${color}1f` }}
        >
            {language}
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
    const { locale, t } = useI18n()
    const zh = locale === 'zh'
    const user = useAuthStore((s) => s.user)
    const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>(DEFAULT_AVATAR_STYLE)
    const [open, setOpen] = useState(false)
    const [projects, setProjects] = useState<Project[]>([])
    const [loading, setLoading] = useState(false)
    const [query, setQuery] = useState('')
    const rootRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!user?.email) {
            setAvatarStyle(DEFAULT_AVATAR_STYLE)
            return
        }
        const read = () => setAvatarStyle(getAvatarStyle(user.email))
        read()
        window.addEventListener(AVATAR_CHANGED_EVENT, read)
        return () => window.removeEventListener(AVATAR_CHANGED_EVENT, read)
    }, [user?.email])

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
        // 自带 TooltipProvider：app providers 已有，这里兜底让组件在任意测试/ Storybook 环境可独立渲染。
        <TooltipProvider>
        <div ref={rootRef} className="relative px-2 pb-1">
            {/* T5-B：触发按钮常显 scope 徽标（个人/项目），并用 ui/Tooltip 解释当前空间含义。 */}
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        onClick={() => setOpen((v) => !v)}
                        data-testid="space-switcher"
                        className="group flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                        <SpaceAvatar scopeName={currentName} language={currentProject?.language} personal={personal} size="xs" userEmail={user?.email} avatarStyle={avatarStyle} />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-gray-900 dark:text-gray-100">{currentName}</span>
                        <span
                            data-testid="space-scope-badge"
                            className="flex-none rounded bg-gray-100 px-1.5 py-px text-[10px] font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                        >
                            {personal ? t('studio.shell.scopePersonal') : t('studio.shell.scopeProject')}
                        </span>
                        <ChevronsUpDown size={13} className="flex-none text-gray-300 transition-colors group-hover:text-gray-500" />
                    </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[260px]">
                    {personal ? t('studio.shell.scopeTooltipPersonal') : t('studio.shell.scopeTooltipProject')}
                </TooltipContent>
            </Tooltip>

            {open && (
                <div className="absolute left-2 right-2 z-30 mt-1 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/[0.08] dark:bg-gray-900 dark:ring-white/10">
                    {/* 当前空间头块 */}
                    <div className="px-3.5 pb-3 pt-3.5">
                        <div className="flex items-start gap-2.5">
                            <SpaceAvatar scopeName={currentName} language={currentProject?.language} personal={personal} size="lg" userEmail={user?.email} avatarStyle={avatarStyle} />
                            <div className="min-w-0 flex-1 pt-px">
                                <div className="truncate text-[13.5px] font-semibold leading-tight text-gray-900 dark:text-gray-100">{currentName}</div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-400">
                                    <span>
                                        {personal
                                            ? zh
                                                ? '个人创作区 · 草稿不绑项目'
                                                : 'Personal drafts · unbound'
                                            : zh
                                                ? '项目空间'
                                                : 'Project space'}
                                    </span>
                                    {!personal && <LangChip language={currentProject?.language} />}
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
                        <SpaceAvatar scopeName="" personal size="xs" userEmail={user?.email} avatarStyle={avatarStyle} />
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
                                        <SpaceAvatar scopeName={project.name} language={project.language} personal={false} size="xs" />
                                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-gray-800 dark:text-gray-200">
                                            {project.name}
                                        </span>
                                        <LangChip language={project.language} />
                                        {active && <Check size={13} className="flex-none text-gray-900 dark:text-gray-100" strokeWidth={2.5} />}
                                    </button>
                                )
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
        </TooltipProvider>
    )
}
