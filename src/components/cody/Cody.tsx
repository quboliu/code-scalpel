'use client'

/**
 * Cody —— 全局 AI 智能体（虎皮鹦鹉吉祥物）。
 *
 * 单一持久 overlay（永不卸载、无 layoutId、无 AnimatePresence），四形态状态机
 * inline / bar / panel / fullscreen 由 store.form 驱动：position(x/y motionValue)
 * + size(width/height) 在同一元素上 animate(spring)。此架构是防回收残影的核心
 * （见 docs/adr/0009 已修复项；spike v3 验证）。
 *
 * 交互：栖木点击 / Ctrl+` 出仓飞到屏幕正中横条 → Enter 向下展开会话 → 可全屏；
 * Esc/✕ 回收飞回栖木（最小化，会话保留）。非模态半透明、可拖（记位置）。
 * 后端走 store 复用的 /cody/* SSE，本组件不碰后端。
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { motion, useMotionValue, useDragControls, animate } from 'motion/react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, MessageSquare, Minimize2, Plus, Trash2 } from 'lucide-react'
import { useCodyStore } from '@/stores/useCodyStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import { useI18n } from '@/lib/i18n'
import { resolveActionTarget, derivePrimaryReference } from '@/lib/cody/page-context'
import { CodyParrot, type CodyState } from './CodyParrot'
import { ChatMessage } from '@/components/cody/chat-message'
import { StreamingMessage } from '@/components/cody/streaming-message'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { Composer, fetchReferenceLabel, type ComposerCommand, type ComposerReference } from '@/components/composer'
import { buildCodyRegistry } from './codyRegistry'
import { formatReferenceList, MessageReferenceChips } from '@/components/cody/message-metadata'
import type { CodyMessage } from '@/lib/api'

const PERCH = { left: 210, top: 12 } // navbar 左区，让开「Code Scalpel」品牌字（实测 brand right≈183，留 ~27px gap）
const INLINE_SIZE = 40
const BAR_WIDTH = 640
const PANEL_WIDTH = 640
const PANEL_HEIGHT = 560
const BAR_HEIGHT = 64
const MIN_BAR_WIDTH = 360
const MIN_PANEL_WIDTH = 360
const MIN_PANEL_HEIGHT = 320
const VIEWPORT_PADDING = 8
const SHEET_PADDING = 12
const SHELL = { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 } as const

const clamp = (v: number, min: number, max: number) => {
    if (max <= min) return max
    return Math.max(min, Math.min(max, v))
}

function formatConversationTranscript(messages: CodyMessage[], streamingText?: string) {
    const rows = messages
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim())
        .map((m) => {
            const role = m.role === 'user' ? 'User' : 'Cody'
            const refs = formatReferenceList(m.metadata)
            const refLine = refs ? `\n@ ${refs}` : ''
            return `${role}:${refLine}\n${m.content.trim()}`
        })
    const pending = streamingText?.trim()
    if (pending) rows.push(`Cody:\n${pending}`)
    return rows.join('\n\n')
}

export function Cody() {
    const form = useCodyStore((s) => s.form)
    const position = useCodyStore((s) => s.position)
    const launchAnchor = useCodyStore((s) => s.launchAnchor)
    const messages = useCodyStore((s) => s.messages)
    const stream = useCodyStore((s) => s.stream)
    const conversationId = useCodyStore((s) => s.conversationId)
    const conversations = useCodyStore((s) => s.conversations)
    const sendMessage = useCodyStore((s) => s.sendMessage)
    const cancelSession = useCodyStore((s) => s.cancelSession)
    const retryLastMessage = useCodyStore((s) => s.retryLastMessage)
    const loadConversation = useCodyStore((s) => s.loadConversation)
    const loadConversations = useCodyStore((s) => s.loadConversations)
    const newConversation = useCodyStore((s) => s.newConversation)
    const deleteConversation = useCodyStore((s) => s.deleteConversation)
    const summon = useCodyStore((s) => s.summon)
    const recall = useCodyStore((s) => s.recall)
    const expand = useCodyStore((s) => s.expand)
    const collapse = useCodyStore((s) => s.collapse)
    const toggleFullscreen = useCodyStore((s) => s.toggleFullscreen)
    const setSize = useCodyStore((s) => s.setSize)
    const size = useCodyStore((s) => s.size)
    const setPosition = useCodyStore((s) => s.setPosition)
    const glassOpacity = useCodyStore((s) => s.glassOpacity)
    const setGlassOpacity = useCodyStore((s) => s.setGlassOpacity)
    const authed = useAuthStore((s) => s.isAuthenticated)

    // —— 页面感知 + 动作桥 ——
    const router = useRouter()
    const pathname = usePathname()
    const syncPath = useCodyPageContextStore((s) => s.syncPath)
    const pendingAction = useCodyPageContextStore((s) => s.pendingAction)
    const clearPendingAction = useCodyPageContextStore((s) => s.clearPendingAction)
    const { t } = useI18n()

    const [flying, setFlying] = useState(false)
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
    const [isFullSidebarOpen, setIsFullSidebarOpen] = useState(true)
    const [vp, setVp] = useState({ w: 1280, h: 800 })
    const [isResizingBar, setIsResizingBar] = useState(false)
    const [isResizingPanel, setIsResizingPanel] = useState(false)

    const x = useMotionValue(PERCH.left)
    const y = useMotionValue(PERCH.top)
    // 初始尺寸必须用 inline 尺寸（初始 form 恒为 'inline'）：若用 BAR_WIDTH，
    // 每次挂载（跨 layout 切换会 remount Cody）shell 从 640→40 收缩，居中的栖木
    // 鹦鹉随之从右往左滑出一条轨迹（已修 bug）。
    const shellWidth = useMotionValue(INLINE_SIZE)
    const shellHeight = useMotionValue(INLINE_SIZE)
    const dragControls = useDragControls()
    const endRef = useRef<HTMLDivElement>(null)
    const shellRef = useRef<HTMLDivElement>(null)
    const lastParrotClickRef = useRef(0)
    const previousFormRef = useRef(form)
    const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    const isInline = form === 'inline'
    const isBar = form === 'bar'
    const isPanel = form === 'panel'
    const isFull = form === 'fullscreen'
    const isNarrow = vp.w < 768
    const open = !isInline
    const draggable = (isBar || isPanel) && !isNarrow
    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'
    const isResizing = isResizingBar || isResizingPanel
    const shouldRenderHistory = isFull && authed
    const shellBackground = `hsl(var(--background) / ${glassOpacity})`
    const sectionBackground = `hsl(var(--background) / ${Math.max(glassOpacity - 0.08, 0.34)})`
    const barMaxWidth = Math.max(VIEWPORT_PADDING * 2, vp.w - VIEWPORT_PADDING * 2)
    const panelMaxWidth = Math.max(VIEWPORT_PADDING * 2, vp.w - VIEWPORT_PADDING * 2)
    const panelMaxHeight = Math.max(VIEWPORT_PADDING * 2, vp.h - VIEWPORT_PADDING * 2)

    const clampBarWidth = (width: number) => clamp(width, MIN_BAR_WIDTH, barMaxWidth)
    const clampPanelWidth = (width: number) => clamp(width, MIN_PANEL_WIDTH, panelMaxWidth)
    const clampPanelHeight = (height: number) => clamp(height, MIN_PANEL_HEIGHT, panelMaxHeight)

    const barTargetWidth = clampBarWidth(size?.barWidth ?? BAR_WIDTH)
    const panelTargetWidth = clampPanelWidth(size?.panelWidth ?? PANEL_WIDTH)
    const panelTargetHeight = clampPanelHeight(size?.panelHeight ?? PANEL_HEIGHT)
    const hasComposerContext = composerRefs.length > 0 || Boolean(composerCommand)
    const barTargetHeight = hasComposerContext ? 104 : BAR_HEIGHT
    const inlineAnchor = launchAnchor ?? { left: PERCH.left, top: PERCH.top }

    const flightBeat = useCallback(() => {
        if (flightTimerRef.current) clearTimeout(flightTimerRef.current)
        setFlying(true)
        flightTimerRef.current = setTimeout(() => {
            setFlying(false)
            flightTimerRef.current = null
        }, 650)
    }, [])

    const codyState: CodyState = flying
        ? 'flying'
        : isStreaming
          ? 'thinking'
          : stream.status === 'done' && stream.result
            ? 'has-response'
            : 'idle'

    // 视口尺寸
    useEffect(() => {
        const u = () => setVp({ w: window.innerWidth, h: window.innerHeight })
        u()
        window.addEventListener('resize', u)
        return () => window.removeEventListener('resize', u)
    }, [])

    // 滚动隔离：鼠标在 Cody 外壳上滚轮时，不让后面页面跟着滚（无论悬浮/全屏）。
    // 指针下若有能消化此方向滚动的内部可滚区则放行；否则（无可滚区/已到边界）preventDefault
    // 阻止页面滚。非 passive 监听才能 preventDefault；只在 Cody 上拦截，非模态不受影响。
    useEffect(() => {
        if (!open) return
        const shell = shellRef.current
        if (!shell) return
        const onWheel = (e: WheelEvent) => {
            let el = e.target as HTMLElement | null
            while (el && el !== shell) {
                const style = window.getComputedStyle(el)
                const scrollableY =
                    (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
                    el.scrollHeight > el.clientHeight
                if (scrollableY) {
                    const atTop = el.scrollTop <= 0
                    const atBottom = Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight
                    if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) return // 内部可滚区消化
                    break // 该可滚区已到此方向边界 → 阻止页面滚
                }
                el = el.parentElement
            }
            e.preventDefault()
        }
        shell.addEventListener('wheel', onWheel, { passive: false })
        return () => shell.removeEventListener('wheel', onWheel)
    }, [open])

    // 路由变化 → 同步当前页面上下文快照（供 sendMessage 携带给 Cody）
    useEffect(() => {
        syncPath(pathname || '/')
    }, [pathname, syncPath])

    // 动作桥：消费 Cody 经 request_page_action 发来的 pendingAction。
    // 安全边界：只执行当前页面 PageContext.actions 白名单内的动作，且第一阶段
    // 仅放行 navigate 类（纯前端路由跳转、无副作用）；click/custom 暂不执行。
    useEffect(() => {
        if (!pendingAction) return
        const { context } = useCodyPageContextStore.getState()
        const action = context.actions.find((a) => a.id === pendingAction.actionId)
        try {
            if (!action) {
                console.warn('[Cody] 页面动作未在白名单内，拒绝执行:', pendingAction.actionId)
                return
            }
            if (action.kind === 'navigate' && action.to) {
                const target = resolveActionTarget(action.to, pendingAction.params)
                router.push(target)
            } else {
                // click/custom：第一阶段不执行破坏性/页面内副作用动作
                console.warn('[Cody] 暂不支持的页面动作类型:', action.kind, action.id)
            }
        } finally {
            clearPendingAction()
        }
    }, [pendingAction, router, clearPendingAction])

    // 恢复持久会话（仅登录态——公共客服不持久化历史）
    useEffect(() => {
        if (authed && conversationId && messages.length === 0) loadConversation(conversationId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authed])

    // 全屏进入时加载历史列表（仅登录态且只在 fullscreen 触发）
    useEffect(() => {
        if (isFull && authed) {
            loadConversations()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isFull, authed])

    // 目标几何（含 position 记忆 + 视口 clamp）
    const targetWidth =
        isFull ? vp.w : isInline ? INLINE_SIZE : isNarrow && isBar ? vp.w - SHEET_PADDING * 2 : isNarrow && isPanel ? vp.w - SHEET_PADDING * 2 : isBar ? barTargetWidth : panelTargetWidth
    const targetHeight =
        isFull ? vp.h : isInline ? INLINE_SIZE : isNarrow && isBar ? barTargetHeight : isNarrow && isPanel ? Math.min(panelTargetHeight, vp.h * 0.72) : isBar
            ? barTargetHeight
            : panelTargetHeight
    const centerX = Math.round((vp.w - targetWidth) / 2)
    const centerY = Math.round(vp.h * 0.16)
    const baseFx =
        isFull ? 0 : isInline ? inlineAnchor.left : isNarrow && (isBar || isPanel) ? SHEET_PADDING : clamp(position?.x ?? centerX, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, vp.w - targetWidth - VIEWPORT_PADDING))
    const baseFy =
        isFull ? 0 : isInline
            ? inlineAnchor.top
            : isNarrow && (isBar || isPanel)
              ? vp.h - targetHeight - SHEET_PADDING
              : clamp(position?.y ?? centerY, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, vp.h - targetHeight - VIEWPORT_PADDING))
    const flightToOpen = flying && !isInline
    const motionWidth = flying ? INLINE_SIZE : targetWidth
    const motionHeight = flying ? INLINE_SIZE : targetHeight
    const motionX = flightToOpen ? Math.round((vp.w - INLINE_SIZE) / 2) : baseFx
    const motionY = flightToOpen ? centerY : baseFy

    useLayoutEffect(() => {
        const previousForm = previousFormRef.current
        if (previousForm === 'inline' && !isInline) {
            x.set(inlineAnchor.left)
            y.set(inlineAnchor.top)
            shellWidth.set(INLINE_SIZE)
            shellHeight.set(INLINE_SIZE)
            flightBeat()
        }
        if (isInline && !flying) {
            x.set(inlineAnchor.left)
            y.set(inlineAnchor.top)
            shellWidth.set(INLINE_SIZE)
            shellHeight.set(INLINE_SIZE)
        }
        previousFormRef.current = form
    }, [flightBeat, flying, form, inlineAnchor.left, inlineAnchor.top, isInline, shellHeight, shellWidth, x, y])

    // form / 视口变化 → 命令式 animate x/y 到锚点（drag 写同一对 x/y）
    useEffect(() => {
        const cx = animate(x, motionX, SHELL)
        const cy = animate(y, motionY, SHELL)
        const cw = isResizing ? null : animate(shellWidth, motionWidth, SHELL)
        const ch = isResizing ? null : animate(shellHeight, motionHeight, SHELL)
        return () => {
            cx.stop()
            cy.stop()
            cw?.stop()
            ch?.stop()
        }
    }, [form, vp.w, vp.h, motionX, motionY, motionWidth, motionHeight, isResizing, x, y, shellWidth, shellHeight])

    // 自动滚到底
    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, stream.textDelta])

    const doSummon = () => {
        flightBeat()
        summon()
    }
    // bar 态双击鹦鹉 → 进全屏（两次点击在 350ms 内）
    const onParrotDoubleTap = () => {
        const now = performance.now()
        if (now - lastParrotClickRef.current < 350) {
            lastParrotClickRef.current = 0
            toggleFullscreen()
        } else {
            lastParrotClickRef.current = now
        }
    }
    const doRecall = () => {
        flightBeat()
        recall()
    }

    const [copiedId, setCopiedId] = useState<string | null>(null)
    const copyText = async (text: string, id?: string) => {
        if (!text) return
        let ok = false
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text)
                ok = true
            }
        } catch {
            ok = false
        }
        if (!ok) {
            // 不安全上下文（http 非 localhost）下 navigator.clipboard 为 undefined，用 execCommand 兜底
            try {
                const ta = document.createElement('textarea')
                ta.value = text
                ta.style.position = 'fixed'
                ta.style.top = '-9999px'
                ta.setAttribute('readonly', '')
                document.body.appendChild(ta)
                ta.select()
                ok = document.execCommand('copy')
                document.body.removeChild(ta)
            } catch {
                ok = false
            }
        }
        if (ok && id) {
            setCopiedId(id)
            setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500)
        }
    }
    const copyMessage = (text: string, id?: string) => copyText(text, id)
    const conversationTranscript = formatConversationTranscript(messages, stream.textDelta)
    const hasConversationToCopy = Boolean(conversationTranscript.trim())
    const copyConversation = () => copyText(conversationTranscript, 'conversation')

    // —— 共享 Composer 接入（panel / fullscreen）——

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

    const startDrag = (e: ReactPointerEvent) => {
        if (!draggable) return
        const t = e.target as HTMLElement
        if (t.closest('input, button, kbd, textarea')) return
        dragControls.start(e)
    }

    const onBarResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!isBar) return
        e.preventDefault()
        e.stopPropagation()

        const startW = shellWidth.get()
        const startX = e.clientX
        const target = e.currentTarget

        if ('setPointerCapture' in target) target.setPointerCapture(e.pointerId)
        setIsResizingBar(true)

        const onPointerMove = (ev: PointerEvent) => {
            shellWidth.set(clampBarWidth(startW + (ev.clientX - startX)))
        }

        const onPointerEnd = () => {
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('pointerup', onPointerEnd)
            window.removeEventListener('pointercancel', onPointerEnd)
            if ('releasePointerCapture' in target && target.hasPointerCapture?.(e.pointerId)) {
                target.releasePointerCapture(e.pointerId)
            }
            const finalWidth = clampBarWidth(shellWidth.get())
            shellWidth.set(finalWidth)
            setSize({ barWidth: finalWidth })
            setIsResizingBar(false)
        }

        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerEnd, { once: true })
        window.addEventListener('pointercancel', onPointerEnd, { once: true })
    }

    const onPanelResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!isPanel) return
        e.preventDefault()
        e.stopPropagation()

        const startW = shellWidth.get()
        const startH = shellHeight.get()
        const startX = e.clientX
        const startY = e.clientY
        const target = e.currentTarget

        if ('setPointerCapture' in target) target.setPointerCapture(e.pointerId)
        setIsResizingPanel(true)

        const onPointerMove = (ev: PointerEvent) => {
            shellWidth.set(clampPanelWidth(startW + (ev.clientX - startX)))
            shellHeight.set(clampPanelHeight(startH + (ev.clientY - startY)))
        }

        const onPointerEnd = () => {
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('pointerup', onPointerEnd)
            window.removeEventListener('pointercancel', onPointerEnd)
            if ('releasePointerCapture' in target && target.hasPointerCapture?.(e.pointerId)) {
                target.releasePointerCapture(e.pointerId)
            }
            const nextWidth = clampPanelWidth(shellWidth.get())
            const nextHeight = clampPanelHeight(shellHeight.get())
            shellWidth.set(nextWidth)
            shellHeight.set(nextHeight)
            setSize({ panelWidth: nextWidth, panelHeight: nextHeight })
            setIsResizingPanel(false)
        }

        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerEnd, { once: true })
        window.addEventListener('pointercancel', onPointerEnd, { once: true })
    }

    // 快捷键
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && e.key === '`') {
                e.preventDefault()
                open ? doRecall() : doSummon()
            } else if (e.key === 'Escape' && open) {
                e.preventDefault()
                doRecall()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open])

    if (isInline && !flying) return null

    return (
        <motion.div
            ref={shellRef}
            style={
                isInline || flying
                    ? { x, y, width: shellWidth, height: shellHeight }
                    : { x, y, width: shellWidth, height: shellHeight, backgroundColor: shellBackground }
            }
            animate={{ borderRadius: isFull && !flying ? 0 : flying ? 999 : 16 }}
            transition={SHELL}
            drag={draggable && !flying}
            dragListener={false}
            dragControls={dragControls}
            dragMomentum={false}
            dragElastic={0.06}
            onDragEnd={() => setPosition({ x: x.get(), y: y.get() })}
            className={`fixed left-0 top-0 z-[60] flex flex-col text-foreground ${
                isInline || flying
                    ? 'pointer-events-none overflow-visible'
                    : // 注意：不要加 `relative` —— 会覆盖基础的 `fixed`，使 bar/panel 在长页面
                      // 脱离视口定位、随滚动跑到文档底部（fixed 本身已是 absolute 子元素的定位上下文）。
                      'overflow-hidden rounded-2xl border border-border/50 bg-background/80 shadow-2xl shadow-black/20 backdrop-blur-xl'
            }`}
        >
            {flying && (
                <div className="flex h-full w-full items-center justify-center">
                    <CodyParrot size={30} state="flying" />
                </div>
            )}

            {/* bar：居中横条输入条 */}
            {isBar && !flying && (
                <div className="flex h-full cursor-grab items-center gap-3 px-4 active:cursor-grabbing" onPointerDown={startDrag}>
                    {/* 双击鹦鹉直接进全屏。用 button（startDrag 排除 button，不当拖拽起点）+
                        两次点击计时检测，比依赖原生 dblclick 与 framer-motion 拖拽共存更稳。 */}
                    <button
                        type="button"
                        onClick={onParrotDoubleTap}
                        title={t('cody.dblClickFullscreen')}
                        className="flex shrink-0 cursor-pointer select-none items-center"
                    >
                        <motion.div
                            animate={flying ? { rotate: -14, scale: 1.08 } : { rotate: 0, scale: 1 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                        >
                            <CodyParrot size={28} state={codyState} />
                        </motion.div>
                    </button>
                    <button
                        type="button"
                        onClick={startNewConversation}
                        title={t('cody.newConversation')}
                        aria-label={t('cody.newConversation')}
                        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                    <Composer
                        registry={codyRegistry}
                        value={composerDraft}
                        references={composerRefs}
                        command={composerCommand}
                        onChange={setComposerDraft}
                        onReferencesChange={setComposerRefs}
                        onCommandChange={setComposerCommand}
                        onSubmit={sendFromComposer}
                        placeholder={authed ? t('cody.barPlaceholderAuthed') : t('cody.barPlaceholderGuest')}
                        disabled={isStreaming}
                        variant="compact"
                        autoFocus
                        className="flex-1"
                    />
                    <button
                        type="button"
                        onClick={copyConversation}
                        disabled={!hasConversationToCopy}
                        title={copiedId === 'conversation' ? t('cody.conversationCopied') : t('cody.copyConversation')}
                        aria-label={t('cody.copyConversation')}
                        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {copiedId === 'conversation' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    </button>
                    <button
                        type="button"
                        onClick={expand}
                        title={t('cody.expandCody')}
                        className="rounded-md px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        aria-label={t('cody.expandCody')}
                    >
                        <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <kbd className="rounded bg-foreground/10 px-1.5 py-0.5 text-[10px] text-muted-foreground">Ctrl+`</kbd>
                    {!isNarrow && (
                        <div
                            role="presentation"
                            onPointerDown={onBarResizePointerDown}
                            className="flex h-full cursor-ew-resize items-center justify-end px-1 text-muted-foreground/60"
                            title={t('cody.resizeWidth')}
                        >
                            <span className="h-4 w-px bg-border/70" />
                            <span className="h-4 w-px -ml-px bg-border/50" />
                        </div>
                    )}
                </div>
            )}

            {/* panel / fullscreen：完整会话 */}
            {(isPanel || isFull) && !flying && (
                <div className="flex h-full min-h-0">
                    {isFull ? (
                        <>
                            {shouldRenderHistory && (
                                <aside
                                    style={{ backgroundColor: shellBackground }}
                                    className={`hidden h-full min-h-0 overflow-hidden border-r border-border/40 lg:flex ${
                                        isFullSidebarOpen ? 'w-[260px]' : 'w-14'
                                    } flex-col`}
                                >
                                    <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
                                        <div className={`flex items-center gap-2 ${isFullSidebarOpen ? '' : 'justify-center w-full'}`}>
                                            <CodyParrot size={18} state={codyState} />
                                            <span className={isFullSidebarOpen ? 'text-sm font-medium' : 'sr-only'}>{t('cody.title')}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsFullSidebarOpen((value) => !value)}
                                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
                                            aria-label={isFullSidebarOpen ? t('cody.collapse') : t('cody.expandCody')}
                                            title={isFullSidebarOpen ? t('cody.collapse') : t('cody.expandCody')}
                                        >
                                            {isFullSidebarOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                        </button>
                                    </div>

                                    {isFullSidebarOpen && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={startNewConversation}
                                                title={t('cody.newConversation')}
                                                aria-label={t('cody.newConversation')}
                                                className="m-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-border/40 bg-background/80 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-background/90"
                                            >
                                                <Plus className="h-4 w-4" />
                                                <span>{t('cody.newChat')}</span>
                                            </button>

                                            <div className="border-t border-border/40 p-3">
                                                <p className="mb-1 text-xs font-medium text-muted-foreground">{t('cody.workspace')}</p>
                                                {/* 预留功能区：后续接入 Cody 专属项目功能入口 */}
                                                <div className="rounded-md border border-dashed border-border/50 px-3 py-2 text-xs text-muted-foreground">
                                                    {t('cody.comingSoon')}
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between border-b border-border/40 px-3 py-2">
                                                <span className="text-sm font-medium">{t('cody.recents')}</span>
                                            </div>
                                            <div className="flex-1 overflow-y-auto">
                                                {conversations.length === 0 ? (
                                                    <div className="px-3 py-8 text-center text-xs text-muted-foreground">{t('cody.noConversations')}</div>
                                                ) : (
                                                    <ul className="p-1">
                                                        {conversations.map((conv) => {
                                                            const active = conversationId === conv.id
                                                            const title = conv.title || t('cody.newConversation')
                                                            return (
                                                                <li
                                                                    key={conv.id}
                                                                    className={`group flex items-center gap-2 rounded-md px-2 py-2 ${
                                                                        active ? 'bg-background text-foreground' : 'text-muted-foreground'
                                                                    } hover:bg-background/70`}
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => loadConversation(conv.id)}
                                                                        className="min-w-0 flex-1 text-left"
                                                                    >
                                                                        <div className="flex items-center gap-2">
                                                                            <MessageSquare className={`h-4 w-4 shrink-0 ${active ? 'text-foreground' : 'text-muted-foreground'}`} />
                                                                            <span className="min-w-0 flex-1 truncate text-sm">{title}</span>
                                                                        </div>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation()
                                                                            deleteConversation(conv.id)
                                                                        }}
                                                                        title={t('cody.deleteConversation')}
                                                                        aria-label={t('cody.deleteConversation')}
                                                                        className="invisible rounded p-1 text-muted-foreground transition-all group-hover:visible hover:bg-red-500/10 hover:text-red-500"
                                                                    >
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </button>
                                                                </li>
                                                            )
                                                        })}
                                                    </ul>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    <div className="border-t border-border/40 px-3 py-3">
                                        <label className="block">
                                            <span className="mb-1 block text-xs text-muted-foreground">Glass</span>
                                            <input
                                                type="range"
                                                min={0.4}
                                                max={1}
                                                step={0.05}
                                                value={glassOpacity}
                                                onChange={(event) =>
                                                    setGlassOpacity(Number(event.target.value))
                                                }
                                                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted/40"
                                                aria-label="Glass opacity"
                                            />
                                            <div className="mt-1 text-xs text-muted-foreground">
                                                {Math.round(glassOpacity * 100)}%
                                            </div>
                                        </label>
                                    </div>
                                </aside>
                            )}

                            <section className="relative flex min-h-0 min-w-0 flex-1 flex-col" style={{ backgroundColor: sectionBackground }}>
                                {/* 全屏主区 header 不再重复 Cody 品牌（侧栏已有），只留右侧控件 */}
                                <div className={`flex items-center gap-2 border-b border-border/40 px-3 py-2 ${isFull ? '' : 'cursor-grab active:cursor-grabbing'}`} onPointerDown={startDrag}>
                                    <div className="ml-auto flex items-center gap-1">
                                        <button
                                            onClick={startNewConversation}
                                            title={t('cody.newConversation')}
                                            aria-label={t('cody.newConversation')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            onClick={copyConversation}
                                            disabled={!hasConversationToCopy}
                                            title={copiedId === 'conversation' ? t('cody.conversationCopied') : t('cody.copyConversation')}
                                            aria-label={t('cody.copyConversation')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            {copiedId === 'conversation' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                        </button>
                                        <button
                                            onClick={collapse}
                                            title={t('cody.collapse')}
                                            aria-label={t('cody.collapse')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <Minimize2 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            onClick={toggleFullscreen}
                                            title={isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                                            aria-label={isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            {isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                                        </button>
                                        <button
                                            onClick={doRecall}
                                            title={t('cody.recall')}
                                            aria-label={t('cody.recall')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <ChevronDown className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>

                                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
                                    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col space-y-4">
                                        {messages.length === 0 && stream.status === 'idle' && (
                                            <div className="flex flex-1 items-center justify-center py-12 text-center">
                                                <p className="max-w-md text-sm text-muted-foreground">{authed ? t('cody.emptyAuthed') : t('cody.emptyGuest')}</p>
                                            </div>
                                        )}
                                        {messages.map((m) =>
                                            m.role === 'user' ? (
                                                <div key={m.id} className="flex justify-end">
                                                    <div className="max-w-[76%]">
                                                        <MessageReferenceChips metadata={m.metadata} />
                                                        <div className="rounded-2xl bg-muted/60 px-3 py-2 text-sm text-foreground">{m.content}</div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div key={m.id} className="w-full space-y-2">
                                                    {m.content ? <MarkdownView markdown={m.content} compact /> : <p className="text-sm text-muted-foreground">{t('cody.noReply')}</p>}
                                                    <div className="flex justify-start">
                                                        <button
                                                            type="button"
                                                            onClick={() => copyMessage(m.content, m.id)}
                                                            className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-background/80 px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-background"
                                                        >
                                                            {copiedId === m.id ? (
                                                                <>
                                                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                                    {t('cody.copied')}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Copy className="h-3.5 w-3.5" />
                                                                    {t('cody.copy')}
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>
                                                </div>
                                            )
                                        )}
                                        <StreamingMessage stream={stream} onRetry={retryLastMessage} />
                                        <div ref={endRef} />
                                    </div>
                                </div>

                                <div className="border-t border-border/40 p-4">
                                    <div className="mx-auto w-full max-w-3xl space-y-2">
                                        <Composer
                                            registry={codyRegistry}
                                            value={composerDraft}
                                            references={composerRefs}
                                            command={composerCommand}
                                            onChange={setComposerDraft}
                                            onReferencesChange={setComposerRefs}
                                            onCommandChange={setComposerCommand}
                                            onSubmit={sendFromComposer}
                                            placeholder={t('cody.askAnything')}
                                            disabled={isStreaming}
                                        />
                                        <p className="px-2 text-center text-xs text-muted-foreground">{t('cody.disclaimer')}</p>
                                    </div>
                                </div>
                            </section>
                        </>
                    ) : (
                        <>
                            {shouldRenderHistory && (
                                <aside className="hidden w-64 flex-col border-r border-border/60 bg-muted/45 lg:flex">
                                    <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
                                        <span className="text-sm font-medium">{t('cody.history')}</span>
                                        <button
                                            type="button"
                                            onClick={startNewConversation}
                                            title={t('cody.newConversation')}
                                            aria-label={t('cody.newConversation')}
                                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                                        >
                                            <Plus className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <div className="flex-1 overflow-y-auto">
                                        {conversations.length === 0 ? (
                                            <div className="px-3 py-8 text-center text-xs text-muted-foreground">{t('cody.noConversations')}</div>
                                        ) : (
                                            <ul className="p-1">
                                                {conversations.map((conv) => {
                                                    const active = conversationId === conv.id
                                                    const title = conv.title || t('cody.newConversation')
                                                    return (
                                                        <li
                                                            key={conv.id}
                                                            className={`group flex items-center gap-2 rounded-md px-2 py-2 ${
                                                                active ? 'bg-background text-foreground' : 'text-muted-foreground'
                                                            } hover:bg-background/70`}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => loadConversation(conv.id)}
                                                                className="min-w-0 flex-1 text-left"
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <MessageSquare className={`h-4 w-4 shrink-0 ${active ? 'text-foreground' : 'text-muted-foreground'}`} />
                                                                    <span className="min-w-0 flex-1 truncate text-sm">{title}</span>
                                                                </div>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    deleteConversation(conv.id)
                                                                }}
                                                                title={t('cody.deleteConversation')}
                                                                aria-label={t('cody.deleteConversation')}
                                                                className="invisible rounded p-1 text-muted-foreground transition-all group-hover:visible hover:bg-red-500/10 hover:text-red-500"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        </li>
                                                    )
                                                })}
                                            </ul>
                                        )}
                                    </div>
                                </aside>
                            )}

                            {/* flex flex-col 必须有：header(auto)/消息区(flex-1 可滚)/输入框(auto) 纵向堆叠；
                                S2 重构插入此 section 时漏了 flex-col，导致消息区 flex-1 失效、滚不动、内容溢出（已修 bug）。 */}
                            <section className="flex min-h-0 flex-1 flex-col">
                                <div className={`flex items-center gap-2 border-b border-border/40 px-3 py-2 ${isFull ? '' : 'cursor-grab active:cursor-grabbing'}`} onPointerDown={startDrag}>
                                    <motion.div animate={flying ? { rotate: -14, scale: 1.08 } : { rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
                                        <CodyParrot size={26} state={codyState} />
                                    </motion.div>
                                    <span className="text-sm font-medium">{t('cody.title')}</span>
                                    <div className="ml-auto flex items-center gap-1">
                                        <button
                                            onClick={startNewConversation}
                                            title={t('cody.newConversation')}
                                            aria-label={t('cody.newConversation')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            onClick={copyConversation}
                                            disabled={!hasConversationToCopy}
                                            title={copiedId === 'conversation' ? t('cody.conversationCopied') : t('cody.copyConversation')}
                                            aria-label={t('cody.copyConversation')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            {copiedId === 'conversation' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                        </button>
                                        <button
                                            onClick={collapse}
                                            title={t('cody.collapse')}
                                            aria-label={t('cody.collapse')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <Minimize2 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            onClick={toggleFullscreen}
                                            title={isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                                            aria-label={isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            {isFull ? t('cody.exitFullscreen') : t('cody.fullscreen')}
                                        </button>
                                        <button
                                            onClick={doRecall}
                                            title={t('cody.recall')}
                                            aria-label={t('cody.recall')}
                                            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto px-4 py-4 min-h-0">
                                    <div className={`space-y-4 ${isFull ? 'w-full' : 'mx-auto max-w-3xl'}`}>
                                        {messages.length === 0 && stream.status === 'idle' && (
                                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                                <p className="text-sm text-muted-foreground">
                                                    {authed
                                                        ? t('cody.emptyAuthed')
                                                        : t('cody.emptyGuest')
                                                    }
                                                </p>
                                            </div>
                                        )}
                                        {messages.map((m) => (
                                            <ChatMessage
                                                key={m.id}
                                                message={m}
                                                onCopy={copyMessage}
                                                copied={copiedId === m.id}
                                            />
                                        ))}
                                        <StreamingMessage stream={stream} onRetry={retryLastMessage} />
                                        <div ref={endRef} />
                                    </div>
                                </div>

                                <div className="border-t border-border/40 p-3">
                                    <div className={isFull ? '' : 'mx-auto max-w-3xl'}>
                                        <Composer
                                            registry={codyRegistry}
                                            value={composerDraft}
                                            references={composerRefs}
                                            command={composerCommand}
                                            onChange={setComposerDraft}
                                            onReferencesChange={setComposerRefs}
                                            onCommandChange={setComposerCommand}
                                            onSubmit={sendFromComposer}
                                            placeholder={t('cody.chatInputPlaceholder')}
                                            disabled={isStreaming}
                                        />
                                    </div>
                                </div>

                                {isPanel && !isNarrow && (
                                    <div
                                        role="presentation"
                                        onPointerDown={onPanelResizePointerDown}
                                        title="拖拽调整宽高"
                                        className="absolute right-2 bottom-2 z-10 h-4 w-4 cursor-nwse-resize touch-none"
                                    >
                                        <span className="absolute inset-0 border-r-2 border-b-2 border-muted-foreground/50" />
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </div>
            )}
        </motion.div>
    )
}
