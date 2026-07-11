'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { toast } from 'sonner'

import { ApiError, api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

import { ProfileCardReader } from './_components/ProfileCardReader'
import { ProfileEmptyState } from './_components/ProfileEmptyState'
import { SourceUploadCard } from './_components/SourceUploadCard'

export default function ProjectDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const zh = locale === 'zh'

    const { data: project, isLoading: projectLoading } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
        // 分析进行中轮询，analysis_status 推进后自动切出上传/进度态（golden path）。
        refetchInterval: (query) => {
            const status = query.state.data?.analysis_status
            return status === 'analyzing' ? 3000 : false
        },
    })

    const { data: profileCard } = useQuery({
        queryKey: ['space-profile-card', projectId, locale],
        queryFn: () => api.space.profileCard(projectId, locale === 'zh' ? 'zh' : 'en'),
        staleTime: 60_000,
        refetchInterval: (query) => {
            const status = query.state.data?.status?.status
            return status === 'generating' || status === 'queued' ? 3000 : false
        },
    })

    const profileCardMutation = useMutation({
        mutationFn: () => api.artifacts.rerunTrack(projectId, 'profile'),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['space-profile-card', projectId, locale] })
            toast.success(zh ? 'Profile 生成已触发' : 'Profile generation started')
        },
        onError: (err) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(zh ? 'Profile 正在生成中' : 'Profile is already generating')
            } else {
                toast.error(err instanceof Error ? err.message : 'Failed to start Profile generation')
            }
        },
    })

    if (projectLoading) {
        return (
            <div className="mx-auto grid w-full max-w-[1600px] gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                <Skeleton className="h-[720px] rounded-none" />
                <div className="space-y-3">
                    {Array.from({ length: 8 }).map((_, index) => (
                        <Skeleton key={index} className="h-14 rounded-lg" />
                    ))}
                </div>
            </div>
        )
    }

    if (!project) {
        return (
            <div className="mx-auto max-w-3xl px-4 py-6">
                <div className="border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {t('projectOverview.notFound')}
                </div>
            </div>
        )
    }

    const openSpaceHref = profileCard?.item?.path
        ? `/codesets/${projectId}/space?path=${encodeURIComponent(profileCard.item.path)}`
        : `/codesets/${projectId}/space`
    const profileStatus = profileCard?.status?.status
    const profileRunning = profileStatus === 'generating'
    const profileQueued = profileStatus === 'queued'
    const profileMarkdown = profileCard?.found ? profileCard.content?.content || '' : ''

    // ZIP 项目未上传源码/分析中/分析失败 → 上传引导卡（golden path 第一步，
    // 此时 Generate Profile / Space 对空项目都是死路）。
    const needsSource =
        project.source_type === 'zip_upload' &&
        ['none', 'analyzing', 'failed'].includes(project.analysis_status ?? '') &&
        !profileMarkdown

    if (needsSource) {
        return (
            <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white dark:bg-gray-950">
                <SourceUploadCard project={project} zh={zh} />
            </div>
        )
    }

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
            {profileMarkdown ? (
                <ProfileCardReader
                    markdown={profileMarkdown}
                    fileLinkBase={`/codesets/${projectId}/files`}
                    projectId={projectId}
                    profilePath={profileCard?.content?.item.path || profileCard?.item?.path}
                />
            ) : (
                <ProfileEmptyState
                    status={profileCard?.status?.status}
                    error={profileCard?.status?.error_message || profileCard?.status?.last_error}
                    queued={profileQueued}
                    running={profileRunning}
                    onGenerate={() => profileCardMutation.mutate()}
                    generatePending={profileCardMutation.isPending}
                    spaceHref={openSpaceHref}
                    locale={locale}
                />
            )}
        </div>
    )
}
