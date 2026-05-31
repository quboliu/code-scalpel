'use client'

/**
 * Cody —— 虎皮鹦鹉吉祥物（SVG 先行占位）。
 * 角色组件自包含生命感动画，只吃 state 入参；换 Rive 只动本文件（见 docs/adr/0009）。
 *
 *  - flying：双翅展开 + 拍动（出仓/归仓飞行段）
 *  - 非 flying（idle/thinking/has-response，含停靠态与对话态）：bob + 眨眼 + 偶尔啄羽毛 + 缓慢歪头
 *
 * NOTE: 当前 idle 动作为占位级、偏机械；丰富有活力的动作集为 follow-up，派 codex 专门设计
 * （ADR0009 待办 2），届时对外 `state` 契约不变。
 */
import { motion } from 'motion/react'

export type CodyState = 'idle' | 'thinking' | 'has-response' | 'flying'

const cheekByState: Record<CodyState, string> = {
    idle: '#38bdf8',
    thinking: '#f59e0b',
    'has-response': '#10b981',
    flying: '#38bdf8',
}

const pivot = (x: number, y: number) =>
    ({ transformBox: 'view-box', transformOrigin: `${x}px ${y}px` }) as const

export function CodyParrot({ size = 32, state = 'idle' as CodyState }: { size?: number; state?: CodyState }) {
    const flying = state === 'flying'
    const alive = !flying
    const flap = { duration: 0.28, repeat: Infinity, ease: 'easeInOut' as const }

    return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ overflow: 'visible' }} aria-hidden>
            <motion.g
                animate={alive ? { y: [0, -1.6, 0] } : { y: 0 }}
                transition={alive ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
            >
                {flying && (
                    <>
                        <motion.path d="M24 30 Q8 12 2 20 Q6 30 18 34 Z" fill="#15803d" style={pivot(20, 32)} animate={{ rotate: [-12, 22, -12] }} transition={flap} />
                        <motion.path d="M40 30 Q56 12 62 20 Q58 30 46 34 Z" fill="#15803d" style={pivot(44, 32)} animate={{ rotate: [12, -22, 12] }} transition={flap} />
                    </>
                )}

                <path d="M30 44 L22 60 L34 50 Z" fill="#16a34a" />
                <ellipse cx="34" cy="38" rx="15" ry="17" fill="#22c55e" />
                <ellipse cx="34" cy="42" rx="9" ry="11" fill="#86efac" />
                {!flying && <path d="M44 30 Q52 38 46 50 Q42 44 40 34 Z" fill="#15803d" />}

                <motion.g
                    style={pivot(34, 31)}
                    animate={alive ? { rotate: [0, -3, 0, 3, 0] } : { rotate: 0 }}
                    transition={alive ? { duration: 6, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
                >
                    <motion.g
                        style={pivot(34, 31)}
                        animate={alive ? { rotate: [0, 0, 24, 6, 22, 0, 0] } : { rotate: 0 }}
                        transition={alive ? { duration: 4.6, repeat: Infinity, ease: 'easeInOut', times: [0, 0.74, 0.82, 0.86, 0.9, 0.97, 1] } : { duration: 0.2 }}
                    >
                        <circle cx="34" cy="22" r="14" fill="#4ade80" />
                        <path d="M22 22 Q34 8 46 22 Q40 28 34 28 Q28 28 22 22 Z" fill="#fde047" />
                        <circle cx="26" cy="24" r="3" fill={cheekByState[state]} />
                        <circle cx="42" cy="24" r="3" fill={cheekByState[state]} />
                        <path d="M34 25 Q30 27 33 31 Q36 28 38 27 Q36 25 34 25 Z" fill="#fb923c" />
                        <motion.g
                            style={pivot(34, 19)}
                            animate={alive ? { scaleY: [1, 1, 0.12, 1, 1] } : { scaleY: 1 }}
                            transition={alive ? { duration: 3.8, repeat: Infinity, ease: 'easeInOut', times: [0, 0.92, 0.95, 0.98, 1] } : { duration: 0.2 }}
                        >
                            <circle cx="34" cy="19" r="4.5" fill="#1f2937" />
                            <circle cx="35.6" cy="17.4" r="1.5" fill="#fff" />
                        </motion.g>
                    </motion.g>
                </motion.g>
            </motion.g>
        </svg>
    )
}
