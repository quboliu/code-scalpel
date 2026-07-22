'use client'

import Link from 'next/link'
import { Library, Loader2, WandSparkles } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'

export function ProfileEmptyState({
    status,
    error,
    queued,
    running,
    onGenerate,
    generatePending,
    spaceHref,
    locale,
}: {
    status?: string
    error?: string
    queued: boolean
    running: boolean
    onGenerate: () => void
    generatePending: boolean
    spaceHref: string
    locale: string
}) {
    const { t } = useI18n()
    const zh = locale === 'zh'
    const active = queued || running
    const title = running
        ? (zh ? 'Profile 正在生成' : 'Profile is generating')
        : queued
            ? (zh ? 'Profile 正在排队' : 'Profile is queued')
            : (zh ? 'Profile Card 尚未生成' : 'No Profile Card yet')
    const description = running
        ? (zh ? '可以先进入源码、图或任务页面继续工作。生成完成后这里会直接显示画像。' : 'You can keep working in source, graph, or task views. The profile will appear here when ready.')
        : queued
            ? (zh ? '生成任务已经进入队列。队列开始执行后这里会更新为运行中。' : 'The generation job is queued. This view will update when a worker starts it.')
            : (zh ? '首页现在只承载项目画像和功能入口。先生成 Profile，或进入 Space 查看文件。' : 'This home now keeps only the profile and entry points. Generate a profile or open Space.')
    return (
        <div className="flex h-full min-h-0 items-center justify-center overflow-y-auto overscroll-contain bg-white px-6 py-12">
            <div className="max-w-lg text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-gray-500">
                    {running ? <Loader2 className="h-5 w-5 animate-spin" /> : <Library className="h-5 w-5" />}
                </div>
                <h1 className="mt-5 text-xl font-semibold tracking-tight text-gray-950">
                    {title}
                </h1>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                    {description}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {status ? <Tag label={status} variant="neutral" /> : null}
                    {error ? (
                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                            {zh ? '生成失败' : 'Failed'}
                        </span>
                    ) : null}
                </div>
                {error ? <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Button onClick={onGenerate} disabled={generatePending || active} className="gap-1.5 rounded-full px-4">
                        {generatePending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <WandSparkles className="h-3.5 w-3.5" />}
                        {zh ? '生成 Profile' : 'Generate Profile'}
                    </Button>
                    <Button asChild variant="outline" className="gap-1.5 rounded-full border-gray-200 bg-white px-4">
                        <Link href={spaceHref}>
                            <Library className="h-3.5 w-3.5" />
                            Space
                        </Link>
                    </Button>
                </div>
                <p className="mx-auto mt-4 max-w-md text-xs leading-5 text-gray-400">
                    {t('projectOverview.spaceIntro')}
                </p>
            </div>
        </div>
    )
}
