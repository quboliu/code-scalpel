'use client'

import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { toast } from 'sonner'

import { ApiError, api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'

import { CodesetDetailLoadingShell } from './_components/CodesetDetailLoadingShell'
import { ProfileCardReader } from './_components/ProfileCardReader'
import { ProfileEmptyState } from './_components/ProfileEmptyState'
import { SourceUploadCard } from './_components/SourceUploadCard'

export default function ProjectDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const zh = locale === 'zh'

    const { data: project, isLoading: projectLoading, error: projectError, isFetching: projectFetching, refetch: refetchProject } = useQuery({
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
        return <CodesetDetailLoadingShell />
    }

    if (!project) {
        // 仅 ApiError 404 视为"项目不存在"（给返回列表 CTA）；网络/其它失败
        // 一律渲染可重试的加载失败态，绝不能伪装成 not-found。
        const isNotFound = projectError instanceof ApiError && projectError.status === 404
        if (isNotFound) {
            return (
                <div className="mx-auto max-w-3xl px-4 py-6">
                    <div className="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
                        <p className="text-sm font-semibold text-gray-950">{t('projectOverview.notFound')}</p>
                        <p className="mt-2 text-sm text-gray-500">{t('projectOverview.notFoundDesc')}</p>
                        <Button asChild variant="outline" className="mt-5 rounded-full px-4">
                            <Link href="/codesets">{t('projectOverview.backToList')}</Link>
                        </Button>
                    </div>
                </div>
            )
        }
        return (
            <div className="mx-auto max-w-3xl px-4 py-6">
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center">
                    <p className="text-sm font-semibold text-red-700">{t('projectOverview.loadFailedTitle')}</p>
                    <p className="mt-2 text-sm text-red-600">{t('projectOverview.loadFailedDesc')}</p>
                    {projectError?.message ? (
                        <p className="mt-1 text-xs text-red-500">{projectError.message}</p>
                    ) : null}
                    <Button
                        onClick={() => void refetchProject()}
                        disabled={projectFetching}
                        className="mt-5 rounded-full px-4"
                    >
                        {t('projectOverview.retry')}
                    </Button>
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
