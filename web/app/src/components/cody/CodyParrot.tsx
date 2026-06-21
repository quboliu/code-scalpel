'use client'

/**
 * Cody —— 虎皮鹦鹉吉祥物，爪子抓着 / 站在一把手术刀上（呼应 Code Scalpel「代码手术刀」）。
 * 角色组件自包含生命感动画，只吃 state 入参；换 Rive 只动本文件（见 docs/adr/0009）。
 *
 *  - flying：双翅展开 + 拍动，仍抓着手术刀一起飞（出仓/归仓飞行段）
 *  - 非 flying（idle/thinking/has-response）：呼吸 + bob + 眨眼 + 偶尔啄羽毛 + 缓慢歪头
 *
 * 形象（精修版）：双眼 + 高光、收尖加长尾羽（蓝羽尖呼应品牌）、浅腹高光做伪立体、
 * 虎皮鹦鹉鳞状翼纹 + 喉斑、黄脸罩 + 绿冠、随状态变色的颊斑。
 * 手术刀：slate 握柄（防滑纹）+ ferrule 颈环 + 钢制弯刃（#10 刀型，指向右）。
 * flat fill 无 gradient（免多实例 id 冲突），立体感靠多层 flat 叠加。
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
    const isIdle = state === 'idle'
    const isThinking = state === 'thinking'
    const isHappy = state === 'has-response'
    const flap = { duration: 0.28, repeat: Infinity, ease: 'easeInOut' as const }

    const bodySway = isThinking
        ? { rotate: [0, -2.8, 0, 2.4, 0, -1.6, 0] }
        : isHappy
            ? { rotate: [0, 2.2, -1.4, 1.6, 0, -0.8, 0] }
            : { rotate: [0, -2.0, 0, 2.1, 0] }

    const bodySwayTransition = isThinking
        ? { duration: 4.8, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.7 }
        : isHappy
            ? { duration: 2.9, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.2, delay: 0.1 }
            : { duration: 6.4, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.6 }

    const weightShift = isThinking
        ? { x: [0, -0.7, 0, 0.55, 0], y: [0, -0.25, 0, 0.15, 0] }
        : isHappy
            ? { x: [0, -0.3, 0, 0.35, 0], y: [0, -0.12, 0, -0.06, 0] }
            : { x: [0, -0.45, 0, 0.3, 0], y: [0, 0.1, -0.05, 0, 0.05] }

    const weightShiftTransition = isThinking
        ? { duration: 6.6, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.3 }
        : isHappy
            ? { duration: 3.8, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.0 }
            : { duration: 7.1, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 2.8 }

    const preen = isThinking
        ? { rotate: [0, 2.0, -1.8, 0] }
        : isHappy
            ? { rotate: [0, -3.8, 0, 1.6, 0] }
            : { rotate: [0, 0, -6.8, 0, 0, 2.4, 0] }

    const preenTransition = isThinking
        ? { duration: 4.2, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.0 }
        : isHappy
            ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.6 }
            : { duration: 5.3, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 4.4 }

    const headTurn = isThinking
        ? { rotate: [0, -8.0, -4.0, 2.0, 0, 5.6, 0, -1.5, 0] }
        : isHappy
            ? { rotate: [0, 5.2, -4.2, 0] }
            : { rotate: [0, -6.2, 0, 3.4, 0, 0, -3.8, 0] }

    const headTurnTransition = isThinking
        ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.2, times: [0, 0.09, 0.27, 0.4, 0.58, 0.75, 0.9, 1] }
        : isHappy
            ? { duration: 1.35, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.9, times: [0, 0.18, 0.38, 1] }
            : { duration: 6.7, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.9, times: [0, 0.12, 0.33, 0.48, 0.67, 0.82, 0.9, 1] }

    const wingStretch = isThinking
        ? { rotate: [0, -4.8, 0, 0, -2.2, 0] }
        : isHappy
            ? { rotate: [0, -9.8, 0] }
            : { rotate: [0, 0, -10.5, 0, 0, 3.8, 0] }

    const wingStretchTransition = isThinking
        ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.8 }
        : isHappy
            ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.4 }
            : { duration: 8.1, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 2.0 }

    const blink = isThinking
        ? { scaleY: [1, 1, 0.08, 1, 1, 0.08, 1, 1] }
        : isHappy
            ? { scaleY: [1, 1, 0.15, 1, 1] }
            : { scaleY: [1, 1, 0.1, 1, 0.1, 1, 1] }

    const blinkTransition = isThinking
        ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.4, times: [0, 0.8, 0.84, 0.88, 0.92, 0.95, 0.98, 1] }
        : isHappy
            ? { duration: 4.2, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 2.5, times: [0, 0.74, 0.8, 0.92, 1] }
        : { duration: 3.8, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 2.1, times: [0, 0.86, 0.9, 0.94, 0.97, 0.99, 1] }

    const eyeDoze = isIdle
        ? { scaleY: [1, 1, 0.56, 0.56, 1], y: [0, 0, 0.8, 1.1, 0] }
        : { scaleY: 1, y: 0 }

    const eyeDozeTransition = isIdle
        ? { duration: 19.0, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 1.8 }
        : { duration: 0.2 }

    const eyeSpark = isHappy
        ? { opacity: [0.1, 1, 0.25, 0.85], scale: [0.8, 1, 0.92, 1.05] }
        : { opacity: 0, scale: 1 }

    const eyeSparkTransition = isHappy
        ? { duration: 1.2, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.7, times: [0, 0.2, 0.4, 1] }
        : { duration: 0.2 }

    // 呼吸：身体缓慢起伏（生命感底噪）
    const breathe = isThinking
        ? { scale: [1, 1.045, 1] }
        : isHappy
            ? { scale: [1, 1.05, 1] }
            : { scale: [1, 1.03, 1] }
    const breatheTransition = isThinking
        ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' as const }
        : isHappy
            ? { duration: 2.0, repeat: Infinity, ease: 'easeInOut' as const }
            : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const }

    return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ overflow: 'visible' }} aria-hidden>
            <motion.g
                animate={alive ? { y: [0, -1.6, 0] } : { y: 0 }}
                transition={alive ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.6 } : { duration: 0.2 }}
            >
                {/* ===== 手术刀（站在上面，blade 指向右）===== */}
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
                    <path d="M29 52 L28 58.7" />
                    <path d="M28 58.7 q-2.1 0.3 -2.7 1.2" />
                    <path d="M28 58.7 q1.5 0.6 2 1.6" />
                    <path d="M37 52 L37.6 58.7" />
                    <path d="M37.6 58.7 q-1.6 0.5 -2 1.6" />
                    <path d="M37.6 58.7 q2.1 0.3 2.7 1.2" />
                </g>

                <motion.g
                    animate={flying ? { rotate: [1.2, -4.8, 2.1, 0, 1.2], y: [0, -0.4, 0] } : { rotate: [0, 0, 0, 0, 0] }}
                    transition={
                        flying
                            ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' as const, repeatDelay: 0.6, times: [0, 0.28, 0.62, 0.81, 1] }
                            : { duration: 0.2 }
                    }
                >
                    {flying && (
                        <>
                            <motion.path d="M22 30 Q6 11 1 19 Q5 30 17 35 Z" fill="#15803d" style={pivot(18, 32)} animate={{ rotate: [-12, 22, -12] }} transition={flap} />
                            <motion.path d="M42 30 Q58 11 63 19 Q59 30 47 35 Z" fill="#15803d" style={pivot(46, 32)} animate={{ rotate: [12, -22, 12] }} transition={flap} />
                        </>
                    )}

                    {/* 尾羽：加长收尖，扫向左下，蓝羽尖呼应品牌（绘于身体之后→被身体压住根部） */}
                    <path d="M30 46 Q26 53 21 57 Q27 56 31 50 Z" fill="#15803d" />
                    <path d="M22 56.4 Q25 55 28 51.6" stroke="#38bdf8" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.85" />

                    {/* 身体：底色 + 浅腹高光 + 上背暗弧（多层 flat 伪立体）；缓慢呼吸 */}
                    <motion.g
                        style={pivot(32, 42)}
                        animate={alive ? breathe : { scale: 1 }}
                        transition={alive ? breatheTransition : { duration: 0.2 }}
                    >
                        <ellipse cx="32" cy="40" rx="12.5" ry="14.5" fill="#22c55e" />
                        <ellipse cx="31" cy="44" rx="8.6" ry="10.6" fill="#bbf7d0" />
                        <path d="M21.5 33 Q26 30 31 31" stroke="#16a34a" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.45" />
                    </motion.g>

                    <motion.g
                        style={pivot(32, 33)}
                        animate={alive ? bodySway : { rotate: 0 }}
                        transition={alive ? bodySwayTransition : { duration: 0.2 }}
                    >
                        <motion.g
                            style={pivot(32, 33)}
                            animate={alive ? weightShift : { x: 0, y: 0 }}
                            transition={alive ? weightShiftTransition : { duration: 0.2 }}
                        >
                            {/* 折叠翼 + 鳞状羽纹（虎皮鹦鹉斑纹） */}
                            <motion.g
                                style={pivot(44, 36)}
                                animate={alive ? wingStretch : { rotate: 0 }}
                                transition={alive ? wingStretchTransition : { duration: 0.2 }}
                            >
                                {!flying && (
                                    <>
                                        <path d="M40 31 Q50 39 44 50 Q40 45 38 35 Z" fill="#15803d" />
                                        <path d="M40 37 Q44 38.5 46 41" stroke="#166534" strokeWidth="0.8" fill="none" strokeLinecap="round" />
                                        <path d="M39.5 41 Q43 42.5 45 45" stroke="#166534" strokeWidth="0.8" fill="none" strokeLinecap="round" />
                                    </>
                                )}
                            </motion.g>

                            <motion.g
                                style={pivot(32, 33)}
                                animate={alive ? preen : { rotate: 0 }}
                                transition={alive ? preenTransition : { duration: 0.2 }}
                            >
                                <motion.g
                                    style={pivot(32, 21)}
                                    animate={alive ? headTurn : { rotate: 0 }}
                                    transition={alive ? headTurnTransition : { duration: 0.2 }}
                                >
                                    {/* 头：绿头 + 绿冠暗弧 + 黄脸罩 */}
                                    <circle cx="32" cy="21" r="12" fill="#4ade80" />
                                    <path d="M21 18 Q32 9 43 18 Q39 13.6 32 13.2 Q25 13.6 21 18 Z" fill="#22c55e" opacity="0.7" />
                                    <path d="M20.5 21 Q20.5 32 32 32.5 Q43.5 32 43.5 21 Q43.5 15 32 15 Q20.5 15 20.5 21 Z" fill="#fde047" />
                                    {/* 颊斑（随状态变色） */}
                                    <circle cx="23.8" cy="25.2" r="2.4" fill={cheekByState[state]} />
                                    <circle cx="40.2" cy="25.2" r="2.4" fill={cheekByState[state]} />
                                    {/* 喉斑（虎皮鹦鹉细节） */}
                                    <circle cx="29" cy="31" r="0.85" fill="#1f2937" opacity="0.5" />
                                    <circle cx="32" cy="31.7" r="0.85" fill="#1f2937" opacity="0.5" />
                                    <circle cx="35" cy="31" r="0.85" fill="#1f2937" opacity="0.5" />
                                    {/* 蜡膜 + 小钩喙 */}
                                    <path d="M30.4 24.4 Q32 25.5 33.6 24.4 Q32 23.5 30.4 24.4 Z" fill="#93c5fd" opacity="0.9" />
                                    <path d="M30 25.4 Q29.2 28.6 32 29.6 Q34.8 28.6 34 25.4 Q32 26.4 30 25.4 Z" fill="#fb923c" />
                                    {/* 双眼 + 高光 + happy 闪光 */}
                                    <motion.g
                                        style={pivot(32, 20)}
                                        animate={alive ? blink : { scaleY: 1 }}
                                        transition={alive ? blinkTransition : { duration: 0.2 }}
                                    >
                                        <motion.g
                                            style={pivot(32, 20)}
                                            animate={eyeDoze}
                                            transition={alive ? eyeDozeTransition : { duration: 0.2 }}
                                        >
                                            <circle cx="26.6" cy="20" r="2.7" fill="#1f2937" />
                                            <circle cx="37.4" cy="20" r="2.7" fill="#1f2937" />
                                            <circle cx="27.5" cy="18.9" r="0.95" fill="#fff" />
                                            <circle cx="38.3" cy="18.9" r="0.95" fill="#fff" />
                                            <motion.circle cx="26.6" cy="19.4" r="1.0" fill="#fef08a" opacity={isHappy ? 0.6 : 0} style={pivot(26.6, 20)} animate={alive ? eyeSpark : { opacity: 0, scale: 1 }} transition={alive ? eyeSparkTransition : { duration: 0.2 }} />
                                            <motion.circle cx="37.4" cy="19.4" r="1.0" fill="#fef08a" opacity={isHappy ? 0.6 : 0} style={pivot(37.4, 20)} animate={alive ? eyeSpark : { opacity: 0, scale: 1 }} transition={alive ? eyeSparkTransition : { duration: 0.2 }} />
                                        </motion.g>
                                    </motion.g>
                                </motion.g>
                            </motion.g>
                        </motion.g>
                    </motion.g>
                </motion.g>
            </motion.g>
        </svg>
    )
}
