'use client'

/**
 * Cody —— 虎皮鹦鹉吉祥物，爪子抓着 / 站在一把手术刀上（呼应 Code Scalpel「代码手术刀」）。
 * 角色组件自包含生命感动画，只吃 state 入参；换 Rive 只动本文件（见 docs/adr/0009）。
 *
 *  - flying：双翅展开 + 拍动，仍抓着手术刀一起飞（出仓/归仓飞行段）
 *  - 非 flying（idle/thinking/has-response）：bob + 眨眼 + 偶尔啄羽毛 + 缓慢歪头
 *
 * 手术刀：slate 握柄（防滑纹）+ ferrule 颈环 + 钢制弯刃（#10 刀型，指向右），
 * 冷调钢/slate 与暖绿鹦鹉互补、外科感干净；flat fill 无 gradient（免多实例 id 冲突）。
 * NOTE: idle 动作为占位级；丰富动作集为 follow-up 派 codex 专门设计（ADR0009 待办 2）。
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
                {/* ===== 手术刀（Cody 抓着 / 站在上面，blade 指向右）===== */}
                <g>
                    <rect x="6" y="59" width="29" height="4.2" rx="2.1" fill="#475569" />
                    <rect x="8" y="59.5" width="23" height="0.9" rx="0.45" fill="#94a3b8" opacity="0.5" />
                    <line x1="11" y1="60.1" x2="11" y2="62.3" stroke="#1e293b" strokeWidth="0.5" opacity="0.4" />
                    <line x1="13.5" y1="60.1" x2="13.5" y2="62.3" stroke="#1e293b" strokeWidth="0.5" opacity="0.4" />
                    <line x1="16" y1="60.1" x2="16" y2="62.3" stroke="#1e293b" strokeWidth="0.5" opacity="0.4" />
                    <rect x="34" y="58.2" width="3.6" height="6" rx="1" fill="#334155" />
                    <path d="M37.6 59.2 Q50 57 60 60.9 Q50 62.2 37.6 62.6 Z" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="0.3" />
                    <path d="M38 62.3 Q49 61.8 59.4 61" stroke="#f1f5f9" strokeWidth="0.5" fill="none" opacity="0.9" />
                </g>

                {/* ===== 爪子（抓握柄）===== */}
                <g fill="none" stroke="#d97706" strokeWidth="1.7" strokeLinecap="round">
                    <path d="M30 53 L29 58.8" />
                    <path d="M29 58.8 q-2.1 0.3 -2.7 1.2" />
                    <path d="M29 58.8 q1.5 0.6 2 1.6" />
                    <path d="M38 53 L38.5 58.8" />
                    <path d="M38.5 58.8 q-1.6 0.5 -2 1.6" />
                    <path d="M38.5 58.8 q2.1 0.3 2.7 1.2" />
                </g>

                {/* ===== 鹦鹉（原坐标 + 已验证旋转轴）===== */}
                {flying && (
                    <>
                        <motion.path d="M24 30 Q8 12 2 20 Q6 30 18 34 Z" fill="#15803d" style={pivot(20, 32)} animate={{ rotate: [-12, 22, -12] }} transition={flap} />
                        <motion.path d="M40 30 Q56 12 62 20 Q58 30 46 34 Z" fill="#15803d" style={pivot(44, 32)} animate={{ rotate: [12, -22, 12] }} transition={flap} />
                    </>
                )}

                <path d="M30 44 L23 53 L34 49 Z" fill="#16a34a" />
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
