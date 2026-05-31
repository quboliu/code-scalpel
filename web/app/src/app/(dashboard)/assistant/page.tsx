'use client'

/**
 * /assistant —— Cody 全屏深链入口。
 * 不再自渲染会话 UI；命中此路由即把全局 Cody 置为 fullscreen 形态，
 * 由 components/cody/Cody.tsx 的 overlay 渲染（会话历史侧栏见 S2）。
 */

import { useEffect } from 'react'
import { useAdvisorStore } from '@/stores/useAdvisorStore'

export default function AssistantPage() {
    const setForm = useAdvisorStore((s) => s.setForm)
    const loadConversations = useAdvisorStore((s) => s.loadConversations)

    useEffect(() => {
        setForm('fullscreen')
        loadConversations()
    }, [setForm, loadConversations])

    return <div className="min-h-screen bg-background" />
}
