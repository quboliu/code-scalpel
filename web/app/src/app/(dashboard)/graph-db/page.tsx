'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Database } from 'lucide-react'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

/**
 * Graph DB landing page — auto-redirects to the first available codeset's explorer.
 * If no codesets exist, shows an empty state.
 */
export default function GraphDbPage() {
    const { t } = useI18n()
    const router = useRouter()

    const { data, isLoading, error } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })

    const projects = data?.projects || []

    useEffect(() => {
        if (!isLoading && projects.length > 0) {
            router.replace(`/graph-db/${projects[0].id}/explorer`)
        }
    }, [isLoading, projects, router])

    if (isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-[400px]" />
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                {t('projects.failedToLoad')}
            </div>
        )
    }

    if (projects.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-20">
                <Database className="h-12 w-12 text-muted-foreground" />
                <h2 className="mt-4 text-lg font-semibold text-foreground">{t('graphDb.emptyTitle')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('graphDb.emptyDescription')}</p>
            </div>
        )
    }

    // While redirecting
    return (
        <div className="flex items-center justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
        </div>
    )
}
