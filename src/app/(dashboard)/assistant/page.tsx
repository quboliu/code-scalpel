'use client'

/**
 * /assistant —— Cody 全屏深链入口。
 * 不再自渲染会话 UI；命中此路由即把全局 Cody 置为 fullscreen 形态，
 * 由 components/cody/Cody.tsx 的 overlay 渲染（会话历史侧栏见 S2）。
 */

import { useEffect } from 'react'
import { Maximize2, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { useI18n } from '@/lib/i18n'
import { useCodyStore } from '@/stores/useCodyStore'

export default function AssistantPage() {
    const { t } = useI18n()
    const setForm = useCodyStore((s) => s.setForm)
    const loadConversations = useCodyStore((s) => s.loadConversations)

    const openFullscreen = () => {
        setForm('fullscreen')
        void loadConversations()
    }

    useEffect(() => {
        setForm('fullscreen')
        void loadConversations()
    }, [setForm, loadConversations])

    return (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="space-y-5">
                <PageHeader
                    title={t('cody.title')}
                    description={t('cody.disclaimer')}
                    action={
                        <Button size="sm" onClick={openFullscreen} className="gap-1.5 rounded-full px-3.5">
                            <Maximize2 className="h-3.5 w-3.5" />
                            {t('cody.fullscreen')}
                        </Button>
                    }
                />

                <EmptyState
                    icon={<MessageSquare className="h-10 w-10" />}
                    title={t('cody.emptyAuthed')}
                    action={
                        <Button size="sm" onClick={openFullscreen} className="gap-1.5 rounded-full px-3.5">
                            <Maximize2 className="h-3.5 w-3.5" />
                            {t('cody.fullscreen')}
                        </Button>
                    }
                />
            </div>
        </div>
    )
}
