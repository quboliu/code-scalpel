'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, FolderGit2, User } from 'lucide-react'

import { api, type Project } from '@/lib/api'
import { PERSONAL_SCOPE, sameScope, type StudioScope } from '@/lib/studio/scope'

/* Studio 左树顶部的空间切换器（task 202607050629 需求②）：
   「我的空间」（个人 studio，永远第一且默认）与「项目空间」（每个 codeset 一项）
   分组呈现、图标区分——两类空间的界限必须一眼可辨。 */

export default function SpaceSwitcher({
  scope,
  onChange,
}: {
  scope: StudioScope
  onChange: (scope: StudioScope) => void
}) {
  const [open, setOpen] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(false)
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

  const currentLabel = useMemo(() => {
    if (scope.kind === 'personal') return '我的空间'
    return scope.projectName || projects.find((p) => p.id === scope.projectId)?.name || scope.projectId.slice(0, 8)
  }, [scope, projects])

  const pick = (next: StudioScope) => {
    setOpen(false)
    if (!sameScope(next, scope)) onChange(next)
  }

  return (
    <div ref={rootRef} className="relative px-3.5 pb-2">
      <button
        onClick={() => setOpen((v) => !v)}
        data-testid="space-switcher"
        className="flex w-full items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-left hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950"
      >
        {scope.kind === 'personal' ? (
          <User size={14} className="flex-none text-blue-600" />
        ) : (
          <FolderGit2 size={14} className="flex-none text-emerald-600" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">{currentLabel}</span>
          <span className="block text-[10px] uppercase tracking-wide text-gray-400">
            {scope.kind === 'personal' ? 'My space' : 'Project space'}
          </span>
        </span>
        <ChevronDown size={14} className={`flex-none text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-3.5 right-3.5 z-30 mt-1 max-h-[320px] overflow-y-auto rounded-lg border border-gray-100 bg-white py-1 shadow-lg dark:border-gray-800 dark:bg-gray-900">
          <div className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">我的空间</div>
          <button
            onClick={() => pick(PERSONAL_SCOPE)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <User size={13} className="flex-none text-blue-600" />
            <span className="flex-1 truncate">我的空间（个人创作区）</span>
            {scope.kind === 'personal' && <Check size={13} className="flex-none text-blue-600" />}
          </button>
          <div className="my-1 border-t border-gray-100 dark:border-gray-800" />
          <div className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">项目空间</div>
          {loading ? (
            <div className="px-3 py-2 text-[12px] text-gray-400">加载项目...</div>
          ) : projects.length === 0 ? (
            <div className="px-3 py-2 text-[12px] text-gray-400">暂无项目</div>
          ) : (
            projects.map((project) => {
              const active = scope.kind === 'codeset' && scope.projectId === project.id
              return (
                <button
                  key={project.id}
                  onClick={() => pick({ kind: 'codeset', projectId: project.id, projectName: project.name })}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <FolderGit2 size={13} className="flex-none text-emerald-600" />
                  <span className="flex-1 truncate">{project.name}</span>
                  {active && <Check size={13} className="flex-none text-emerald-600" />}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
