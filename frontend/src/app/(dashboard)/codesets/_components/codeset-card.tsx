'use client'

import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { langColor } from '@/lib/lang-color'
import { langIcon } from '@/lib/lang-icon'
import { useEnumLabel } from '@/lib/useEnumLabel'
import { cn } from '@/lib/utils'
import {
    STATUS_TEXT,
    entitiesOf,
    filesOf,
    formatCompactCount,
    statusColor,
    type CodesetProject,
} from './codeset-model'
import { frameworkIcon } from './codeset-icons'

export function CodesetCard({ project, noDesc, selected = false, onToggleSelect }: { project: CodesetProject; noDesc: string; selected?: boolean; onToggleSelect?: () => void }) {
    const { t } = useI18n()
    const queryClient = useQueryClient()
    const enumLabel = useEnumLabel()
    const status = project.analysis_status || 'none'
    const frameworks = (project.frameworks || []).slice(0, 2)
    const language = project.language || 'Unknown'
    const languageIcon = langIcon(project.language)
    const statusText = enumLabel('status', status, STATUS_TEXT[status] || STATUS_TEXT.none)

    // 与详情 layout 同一 queryKey/queryFn（['project', id] → api.projects.get），
    // hover/focus 预热缓存，进入详情即时命中。仅正常 Link 态挂载，选择模式不预取。
    const prefetchDetail = () => {
        queryClient.prefetchQuery({
            queryKey: ['project', project.id],
            queryFn: () => api.projects.get(project.id),
        })
    }

    const content = (
        <>
            <div className="flex items-center gap-2">
                {languageIcon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={languageIcon.src} alt="" className={cn('h-[18px] w-[18px] flex-none', languageIcon.invertDark && 'dark:invert')} />
                ) : (
                    <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: langColor(project.language) }} />
                )}
                <h3 className="min-w-0 flex-1 truncate font-mono text-[15px] font-semibold text-black group-hover:text-blue-700 dark:text-gray-100 dark:group-hover:text-blue-400" title={project.name}>
                    {project.name}
                </h3>
                <span className="flex flex-none items-center gap-1 text-xs">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusColor(status) }} />
                    <span className="text-gray-600 dark:text-gray-400">{statusText}</span>
                </span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-gray-500">
                {project.description || noDesc}
            </p>
            <div className="mt-2 flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-gray-400">
                <span className="uppercase tracking-wide">{language}</span>
                <span className="text-gray-300">•</span>
                <span className="font-medium text-gray-500 dark:text-gray-400">{formatCompactCount(entitiesOf(project))}</span>
                <span>{t('workbench.picker.entities')}</span>
                <span className="text-gray-300">•</span>
                <span>{formatCompactCount(filesOf(project))} {t('workbench.picker.files')}</span>
                {project.kind && <>
                    <span className="text-gray-300">•</span>
                    <span className="truncate">{project.kind}</span>
                </>}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1">
                {frameworks.map((framework) => {
                    const icon = frameworkIcon(framework.name)
                    return (
                        <span key={framework.name} className="tag tag-purple">
                            {icon ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={icon.src} alt="" className={cn('h-3.5 w-3.5 flex-none', icon.invertDark && 'dark:invert')} />
                            ) : null}
                            {framework.name}
                        </span>
                    )
                })}
                {project.license && project.license !== 'Unknown' ? (
                    <span className="tag tag-gray">{project.license}</span>
                ) : null}
                {project.has_tests ? <span className="tag tag-green">{t('workbench.picker.tested')}</span> : null}
            </div>
        </>
    )
    if (onToggleSelect) return <button type="button" onClick={onToggleSelect} aria-pressed={selected} className={cn('overview-card-wrapper group block h-full min-h-36 w-full p-3 text-left', selected && 'ring-2 ring-[var(--cs-accent)] ring-offset-2')}>{content}</button>
    return <Link href={`/codesets/${project.id}`} onMouseEnter={prefetchDetail} onFocus={prefetchDetail} className="overview-card-wrapper group block h-full min-h-36 p-3" aria-label={project.name}>{content}</Link>
}
