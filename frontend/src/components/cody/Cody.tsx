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
 *
 * 本文件只保留「四形态编排」：几何/拖拽/缩放动画在 use-cody-shell、共享 Composer
 * 受控状态在 use-cody-composer-bridge、复制到剪贴板在 use-cody-clipboard；
 * bar/panel/fullscreen 各自的 UI 拆到同目录 cody-bar / cody-panel / cody-fullscreen。
 */

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { motion } from 'motion/react'
import { useCodyStore } from '@/stores/useCodyStore'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import { resolveActionTarget } from '@/lib/cody/page-context'
import { CodyParrot, type CodyState } from './CodyParrot'
import { CodyBar } from './cody-bar'
import { CodyPanel } from './cody-panel'
import { CodyFullscreen } from './cody-fullscreen'
import { useCodyShell, SHELL } from './use-cody-shell'
import { useCodyComposerBridge } from './use-cody-composer-bridge'
import { useCodyClipboard } from './use-cody-clipboard'

export function Cody() {
    const form = useCodyStore((s) => s.form)
    const position = useCodyStore((s) => s.position)
    const launchAnchor = useCodyStore((s) => s.launchAnchor)
    const messages = useCodyStore((s) => s.messages)
    const stream = useCodyStore((s) => s.stream)
    const conversationId = useCodyStore((s) => s.conversationId)
    const loadConversation = useCodyStore((s) => s.loadConversation)
    const loadConversations = useCodyStore((s) => s.loadConversations)
    const summon = useCodyStore((s) => s.summon)
    const recall = useCodyStore((s) => s.recall)
    const toggleFullscreen = useCodyStore((s) => s.toggleFullscreen)
    const setSize = useCodyStore((s) => s.setSize)
    const size = useCodyStore((s) => s.size)
    const setPosition = useCodyStore((s) => s.setPosition)
    const glassOpacity = useCodyStore((s) => s.glassOpacity)
    const authed = useAuthStore((s) => s.isAuthenticated)

    // —— 页面感知 + 动作桥 ——
    const router = useRouter()
    const pathname = usePathname()
    const syncPath = useCodyPageContextStore((s) => s.syncPath)
    const pendingAction = useCodyPageContextStore((s) => s.pendingAction)
    const clearPendingAction = useCodyPageContextStore((s) => s.clearPendingAction)

    const lastParrotClickRef = useRef(0)

    // —— 共享 Composer 受控状态（bar / panel / fullscreen 会话共用）——
    const {
        composerDraft,
        setComposerDraft,
        composerRefs,
        setComposerRefs,
        composerCommand,
        setComposerCommand,
        codyRegistry,
        sendFromComposer,
        startNewConversation,
    } = useCodyComposerBridge()

    // —— 复制到剪贴板（单条消息 / 整段会话文字稿）——
    const { copiedId, copyMessage, copyConversation, hasConversationToCopy } = useCodyClipboard()

    const hasComposerContext = composerRefs.length > 0 || Boolean(composerCommand)

    // —— 外壳几何 / 拖拽 / 缩放 / 出仓收仓动画 ——
    const {
        isNarrow,
        open,
        flying,
        flightBeat,
        shellRef,
        x,
        y,
        shellWidth,
        shellHeight,
        dragControls,
        draggable,
        startDrag,
        onBarResizePointerDown,
        onPanelResizePointerDown,
        onDragEnd,
    } = useCodyShell({ form, launchAnchor, position, size, setPosition, setSize, hasComposerContext })

    const isInline = form === 'inline'
    const isBar = form === 'bar'
    const isPanel = form === 'panel'
    const isFull = form === 'fullscreen'
    const isStreaming = stream.status === 'connecting' || stream.status === 'streaming'
    const shouldRenderHistory = isFull && authed
    const shellBackground = `hsl(var(--background) / ${glassOpacity})`

    const codyState: CodyState = flying
        ? 'flying'
        : isStreaming
          ? 'thinking'
          : stream.status === 'done' && stream.result
            ? 'has-response'
            : 'idle'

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
            onDragEnd={onDragEnd}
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
                <CodyBar
                    codyState={codyState}
                    startDrag={startDrag}
                    onParrotDoubleTap={onParrotDoubleTap}
                    startNewConversation={startNewConversation}
                    codyRegistry={codyRegistry}
                    composerDraft={composerDraft}
                    composerRefs={composerRefs}
                    composerCommand={composerCommand}
                    setComposerDraft={setComposerDraft}
                    setComposerRefs={setComposerRefs}
                    setComposerCommand={setComposerCommand}
                    sendFromComposer={sendFromComposer}
                    copiedId={copiedId}
                    copyConversation={copyConversation}
                    hasConversationToCopy={hasConversationToCopy}
                    isNarrow={isNarrow}
                    onBarResizePointerDown={onBarResizePointerDown}
                />
            )}

            {/* panel / fullscreen：完整会话 */}
            {(isPanel || isFull) && !flying && (
                <div className="flex h-full min-h-0">
                    {isFull ? (
                        <CodyFullscreen
                            shouldRenderHistory={shouldRenderHistory}
                            codyState={codyState}
                            startDrag={startDrag}
                            startNewConversation={startNewConversation}
                            doRecall={doRecall}
                            codyRegistry={codyRegistry}
                            composerDraft={composerDraft}
                            composerRefs={composerRefs}
                            composerCommand={composerCommand}
                            setComposerDraft={setComposerDraft}
                            setComposerRefs={setComposerRefs}
                            setComposerCommand={setComposerCommand}
                            sendFromComposer={sendFromComposer}
                            copiedId={copiedId}
                            copyMessage={copyMessage}
                            copyConversation={copyConversation}
                            hasConversationToCopy={hasConversationToCopy}
                        />
                    ) : (
                        <CodyPanel
                            shouldRenderHistory={shouldRenderHistory}
                            codyState={codyState}
                            startDrag={startDrag}
                            startNewConversation={startNewConversation}
                            doRecall={doRecall}
                            codyRegistry={codyRegistry}
                            composerDraft={composerDraft}
                            composerRefs={composerRefs}
                            composerCommand={composerCommand}
                            setComposerDraft={setComposerDraft}
                            setComposerRefs={setComposerRefs}
                            setComposerCommand={setComposerCommand}
                            sendFromComposer={sendFromComposer}
                            copiedId={copiedId}
                            copyMessage={copyMessage}
                            copyConversation={copyConversation}
                            hasConversationToCopy={hasConversationToCopy}
                            isNarrow={isNarrow}
                            onPanelResizePointerDown={onPanelResizePointerDown}
                        />
                    )}
                </div>
            )}
        </motion.div>
    )
}
