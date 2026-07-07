'use client'

/**
 * Cody 共享 Composer（bar / panel / fullscreen 会话）受控状态桥接（从 Cody.tsx 拆出）。
 *
 * 拥有：正文草稿 + 结构化 @ 引用 + / 命令、稳定全集 registry（ADR 0015 §三-bis）、
 * 页面感知默认引用（当前页主对象自动预挂成可删的默认 @ 引用）、发送态转控。
 * 只挪代码位置，effect 依赖数组与判断逻辑保持原样。
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useCodyStore } from '@/stores/useCodyStore'
import { useI18n } from '@/lib/i18n'
import { derivePrimaryReference } from '@/lib/cody/page-context'
import { fetchReferenceLabel, type ComposerCommand, type ComposerReference } from '@/components/composer'
import { buildCodyRegistry } from './codyRegistry'

export function useCodyComposerBridge() {
    const pathname = usePathname()
    const { t } = useI18n()
    const newConversation = useCodyStore((s) => s.newConversation)
    const sendMessage = useCodyStore((s) => s.sendMessage)
    const expand = useCodyStore((s) => s.expand)
    const form = useCodyStore((s) => s.form)
    const stream = useCodyStore((s) => s.stream)
    const isBar = form === 'bar'
    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'

    // 共享 Composer（bar / panel / fullscreen 会话）的受控状态：正文 + 结构化 @ 引用 + / 命令。
    const [composerDraft, setComposerDraft] = useState('')
    const [composerRefs, setComposerRefs] = useState<ComposerReference[]>([])
    const [composerCommand, setComposerCommand] = useState<ComposerCommand | null>(null)
    // 当前页主对象自动预挂的默认引用（可删）。记录其 kind:id 以便用户删除后不再回灌、
    // 并在路由切换时替换上一页的默认引用。
    const [defaultRefKey, setDefaultRefKey] = useState<string | null>(null)
    // hash / query 不进 usePathname()，但 draw 用 #diagram=、doc 用 ?doc= 承载当前实体。
    // 监听 hashchange / popstate 自增此 nonce，驱动默认引用重算（避免引入 useSearchParams
    // 的 Suspense 约束）。
    const [locationNonce, setLocationNonce] = useState(0)

    // /clear 内置转控：清当前会话（返回 true = 已消费，不落模式 chip）。
    const handleComposerClear = useCallback((): boolean => {
        newConversation()
        return true
    }, [newConversation])

    const startNewConversation = useCallback(() => {
        newConversation()
        setComposerDraft('')
        setComposerCommand(null)
    }, [newConversation])

    // 稳定全集 registry（ADR 0015 §三-bis）——不按路由切。labels 走 i18n。
    const codyRegistry = useMemo(
        () =>
            buildCodyRegistry({
                labels: {
                    codeset: t('composer.kind.codeset'),
                    diagramSet: t('composer.kind.diagram_set'),
                    document: t('composer.kind.document'),
                    writingParadigm: t('composer.kind.writing_paradigm'),
                    diagramParadigm: t('composer.kind.diagram_paradigm'),
                    file: t('composer.kind.file'),
                    cmdClear: t('cody.cmd.clear'),
                },
                onClear: handleComposerClear,
            }),
        [t, handleComposerClear],
    )

    // 页面感知默认引用：路由（或 hash/query）变化时，把当前页主对象预挂成可删的
    // 默认 @ 引用（图页挂该图、doc 页挂该文、codeset 页挂该库）。用户删除后不回灌；
    // 切到新页时替换上一页的默认引用。registry 本身始终是稳定全集，不受此影响。
    useEffect(() => {
        if (!pathname) return
        let cancelled = false
        const primary = derivePrimaryReference(pathname)
        const nextKey = primary ? `${primary.kind}:${primary.id}` : null

        setComposerRefs((prev) => {
            // 先摘掉上一页的默认引用（仅当它仍是「默认」且未被用户手动保留为相同 key）。
            const withoutOldDefault =
                defaultRefKey && defaultRefKey !== nextKey
                    ? prev.filter((r) => `${r.kind}:${r.id}` !== defaultRefKey)
                    : prev
            if (!primary) return withoutOldDefault
            // 已存在同 kind:id（用户已手动 @ 过）则不重复插入。
            if (withoutOldDefault.some((r) => r.kind === primary.kind && r.id === primary.id)) {
                return withoutOldDefault
            }
            return [...withoutOldDefault, { kind: primary.kind, id: primary.id }]
        })
        setDefaultRefKey(nextKey)

        // 异步回填友好 label（chip 不显示裸 UUID）。
        if (primary) {
            fetchReferenceLabel(primary.kind, primary.id).then((label) => {
                if (cancelled || !label) return
                setComposerRefs((prev) =>
                    prev.map((r) =>
                        r.kind === primary.kind && r.id === primary.id ? { ...r, label } : r,
                    ),
                )
            })
        }
        return () => {
            cancelled = true
        }
        // defaultRefKey 故意不入依赖：它由本 effect 自己维护，入依赖会自激发循环。
        // locationNonce 入依赖：hash / query 变化（同路由内换图/换文档）时重算默认引用。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname, locationNonce])

    // hash / query 变化驱动默认引用重算（draw #diagram= / doc ?doc=）。
    useEffect(() => {
        const bump = () => setLocationNonce((n) => n + 1)
        window.addEventListener('hashchange', bump)
        window.addEventListener('popstate', bump)
        return () => {
            window.removeEventListener('hashchange', bump)
            window.removeEventListener('popstate', bump)
        }
    }, [])

    // Composer 发送：携带结构化 references[] / command，发后清正文 + 命令 chip，
    // 但**保留**引用托盘（多轮追问常复用同一上下文；用户可手动删）。
    const sendFromComposer = useCallback(() => {
        const text = composerDraft.trim()
        if (isStreaming) return
        if (!text && !composerCommand) {
            if (isBar) expand()
            return
        }
        if (isBar) expand()
        sendMessage(text, composerRefs, composerCommand)
        setComposerDraft('')
        setComposerCommand(null)
    }, [composerDraft, composerCommand, composerRefs, isBar, isStreaming, expand, sendMessage])

    return {
        composerDraft,
        setComposerDraft,
        composerRefs,
        setComposerRefs,
        composerCommand,
        setComposerCommand,
        codyRegistry,
        sendFromComposer,
        startNewConversation,
    }
}
