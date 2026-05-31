'use client'

/**
 * Cody 丝滑 spike v3 —— 验证 docs/adr/0009 动画底座。
 *
 * 交互（仿 ChatGPT Mac app 快捷唤出）：
 *  inline   —— Cody 缩成左上角栖木（待机）
 *  bar      —— 唤出后飞到「屏幕正中」，居中横条输入条（Spotlight/Raycast 感）
 *  panel    —— 打字/提交后向下长成完整会话面板
 *  fullscreen —— 铺满视口
 *
 * 【关键修复 v3：消除回收时的巨型鹦鹉残影】
 *  v2 用 perch↔shell 共享 layoutId 做飞行 → motion shared-layout 把 40px 栖木内容
 *  按盒比放大去匹配 640px shell（28px 鹦鹉 ×16≈450px）+ crossfade = 大拖影。
 *  v3 改为「单一持久 shell，永不卸载、无 layoutId、无 AnimatePresence」：
 *  position(x/y) + size(width/height) 全在同一个元素上 animate，鹦鹉恒为小尺寸跟随，
 *  无第二节点 → 无 crossfade → 无残影。
 *
 * 其它丝滑做法：拖拽走可写 x/y motionValue（仅 onDragEnd 落位）；只在 mode 变化时
 * 命令式 animate x/y 到目标锚点，drag 直接写同一对 x/y；width/height 走 animate(spring)。
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { motion, useMotionValue, useDragControls, animate } from 'motion/react'
import { Parrot, type CodyState } from './Parrot'

type Mode = 'inline' | 'bar' | 'panel' | 'fullscreen'
const PERCH = { left: 16, top: 14 }
const INLINE_SIZE = 44
const W_OPEN = 640
const SHELL = { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 } as const

export default function CodySpike() {
    const [mode, setMode] = useState<Mode>('inline')
    const [cody, setCody] = useState<CodyState>('idle')
    const [flying, setFlying] = useState(false)
    const [draft, setDraft] = useState('')
    const [msgs, setMsgs] = useState<{ role: 'user' | 'cody'; text: string }[]>([])
    const [vp, setVp] = useState({ w: 1280, h: 800 })

    const x = useMotionValue(PERCH.left)
    const y = useMotionValue(PERCH.top)
    const dragControls = useDragControls()
    const containerRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)

    const isInline = mode === 'inline'
    const isBar = mode === 'bar'
    const isPanel = mode === 'panel'
    const isFull = mode === 'fullscreen'
    const open = !isInline
    const draggable = isBar || isPanel

    // 视口尺寸（居中用）
    useEffect(() => {
        const u = () => setVp({ w: window.innerWidth, h: window.innerHeight })
        u()
        window.addEventListener('resize', u)
        return () => window.removeEventListener('resize', u)
    }, [])

    // 目标几何（按 mode + 视口推导）
    const W = isFull ? vp.w : isInline ? INLINE_SIZE : W_OPEN
    const H = isFull ? vp.h : isInline ? INLINE_SIZE : isBar ? 64 : 560
    const fx = isFull ? 0 : isInline ? PERCH.left : Math.round((vp.w - W_OPEN) / 2)
    const fy = isFull ? 0 : isInline ? PERCH.top : Math.round(vp.h * 0.16)

    // mode / 视口变化 → 命令式 animate x/y 到锚点（drag 写的是同一对 x/y）
    useEffect(() => {
        const cx = animate(x, fx, SHELL)
        const cy = animate(y, fy, SHELL)
        return () => {
            cx.stop()
            cy.stop()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, vp.w, vp.h])

    // 飞行段切到 flying 姿态（展翅），落定收翅
    const flightBeat = () => {
        setFlying(true)
        setTimeout(() => setFlying(false), 650)
    }
    const summon = () => {
        flightBeat()
        setMode('bar')
        setTimeout(() => inputRef.current?.focus(), 80)
    }
    const recall = () => {
        flightBeat()
        setMode('inline')
    }
    const toggleFullscreen = () => setMode(isFull ? (msgs.length ? 'panel' : 'bar') : 'fullscreen')
    const send = () => {
        if (!draft.trim()) return
        setMsgs((m) => [...m, { role: 'user', text: draft.trim() }, { role: 'cody', text: '好的，我看一下……（spike 假回复，不接后端）' }])
        setDraft('')
        setCody('thinking')
        setTimeout(() => setCody('has-response'), 900)
        if (isBar) setMode('panel')
    }

    const startDrag = (e: ReactPointerEvent) => {
        if (!draggable) return
        const t = e.target as HTMLElement
        if (t.closest('input, button, kbd, textarea')) return
        dragControls.start(e)
    }

    // 快捷键
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && e.key === '`') {
                e.preventDefault()
                open ? recall() : summon()
            } else if (e.key === 'Escape' && open) {
                e.preventDefault()
                recall()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open])

    return (
        <div ref={containerRef} className="relative min-h-screen w-full overflow-hidden bg-zinc-950 text-zinc-100">
            {/* 背后假页面：非模态 */}
            <div className="absolute inset-0 overflow-auto p-8 font-mono text-xs leading-6 text-zinc-500 select-text">
                <p className="mb-4 text-sm text-zinc-400">背后「页面内容」—— Cody 悬浮时仍可**选中/滚动**（非模态）。按 <b>Ctrl+`</b> 唤出。</p>
                {Array.from({ length: 80 }).map((_, i) => (
                    <div key={i}>
                        <span className="text-emerald-600/70">{String(i + 1).padStart(3, '0')}</span>{'  '}
                        <span className="text-sky-700/70">func</span> analyze
                        {i % 3 === 0 ? 'Codeset' : i % 3 === 1 ? 'Document' : 'Graph'}(ctx) {'{'} scalpel.cut(node[{i}]) {'}'}
                    </div>
                ))}
            </div>

            {/* HUD */}
            <div className="pointer-events-none absolute bottom-4 right-4 z-10 rounded-lg bg-black/50 px-3 py-2 text-[11px] text-zinc-400 backdrop-blur">
                <div>mode: <b className="text-zinc-200">{mode}</b> · flying: <b className="text-zinc-200">{String(flying)}</b></div>
                <div><b className="text-zinc-200">Ctrl+`</b> 切换 · <b className="text-zinc-200">Esc</b> 回收 · Enter 展开</div>
            </div>

            {/* —— 单一持久 shell（永不卸载、无 layoutId）—— */}
            <motion.div
                style={{ x, y, width: W, height: H }}
                animate={{ width: W, height: H, borderRadius: isFull ? 0 : 16 }}
                transition={SHELL}
                drag={draggable}
                dragListener={false}
                dragControls={dragControls}
                dragMomentum={false}
                dragElastic={0.06}
                className="absolute left-0 top-0 z-40 flex flex-col overflow-hidden border border-white/10 bg-zinc-900/70 shadow-2xl shadow-black/40 backdrop-blur-xl"
            >
                {/* inline：栖木——只露鹦鹉，点击唤出 */}
                {isInline && (
                    <button onClick={summon} aria-label="唤出 Cody" className="flex h-full w-full items-center justify-center">
                        <Parrot size={28} state={flying ? 'flying' : 'idle'} />
                    </button>
                )}

                {/* bar：居中横条输入条 */}
                {isBar && (
                    <div className="flex h-full cursor-grab items-center gap-3 px-4 active:cursor-grabbing" onPointerDown={startDrag}>
                        <motion.div animate={flying ? { rotate: -14, scale: 1.08 } : { rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
                            <Parrot size={28} state={flying ? 'flying' : cody} />
                        </motion.div>
                        <input
                            ref={inputRef}
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && send()}
                            placeholder="问 Cody 点什么…（Enter 展开会话）"
                            className="flex-1 bg-transparent text-[15px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                        />
                        <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-400">Ctrl+`</kbd>
                    </div>
                )}

                {/* panel / fullscreen：完整会话 */}
                {(isPanel || isFull) && (
                    <>
                        <div className={`flex items-center gap-2 border-b border-white/10 px-3 py-2 ${isFull ? '' : 'cursor-grab active:cursor-grabbing'}`} onPointerDown={startDrag}>
                            <motion.div animate={flying ? { rotate: -14, scale: 1.08 } : { rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
                                <Parrot size={26} state={flying ? 'flying' : cody} />
                            </motion.div>
                            <span className="text-sm font-medium">Cody</span>
                            <div className="ml-auto flex items-center gap-1">
                                <button onClick={toggleFullscreen} className="rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-white">{isFull ? '退出全屏' : '全屏'}</button>
                                <button onClick={recall} aria-label="回收 Cody" className="rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-white">✕</button>
                            </div>
                        </div>
                        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
                            {msgs.map((m, i) => (
                                <div key={i} className={m.role === 'user' ? 'ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-sm bg-sky-600/80 px-3 py-2' : 'w-fit max-w-[85%] rounded-2xl rounded-bl-sm bg-white/10 px-3 py-2'}>
                                    {m.text}
                                </div>
                            ))}
                        </div>
                        <div className="border-t border-white/10 p-3">
                            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 ring-1 ring-white/10">
                                <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="输入消息…" className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none" />
                                <button onClick={send} className="rounded-lg bg-sky-600/80 px-3 py-1 text-xs text-white hover:bg-sky-600">发送</button>
                            </div>
                        </div>
                    </>
                )}
            </motion.div>
        </div>
    )
}
