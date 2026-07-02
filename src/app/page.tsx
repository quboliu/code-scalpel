'use client'

/* eslint-disable @next/next/no-img-element */

import { useState, type CSSProperties, type ReactNode } from 'react'
import {
    Activity,
    ArrowRight,
    BookOpen,
    Code2,
    FileText,
    GitBranch,
    Globe2,
    LayoutGrid,
    Network,
    PenTool,
    Users,
    Zap,
    type LucideIcon,
} from 'lucide-react'

type Language = 'zh' | 'en'

const DICT = {
    zh: {
        langToggle: 'EN',
        navDocs: '文档',
        navOpen: '打开 Code Scalpel',
        heroBadge: '面向 Code Agent 时代的代码智能层',
        heroTitleA: '读懂 · 评估 · 重构',
        heroTitleB: '每一个代码仓库',
        heroSub1: 'AI 正在以前所未有的速度生成与迭代代码。Code Scalpel 让',
        heroBoldHuman: '人',
        heroSub2: ' 与 ',
        heroBoldAgent: 'Agent',
        heroSub3: ' 都能更快、更系统、更可靠地理解、评估并重构任何代码项目。',
        heroCta1: '浏览 Codesets',
        heroCta2: '查看示例 Profile',
        dfEyebrow: '一个事实 · 两种形态',
        dfTitle1: '每一份核心产出，都同时拥有',
        dfHuman: '「人类可读」',
        dfMid: '与',
        dfMachine: '「机器可消费」',
        dfEnd: '两种形态 —— 缺一不可。',
        dfDesc: '同一套事实，服务两类读者：让没有背景的人快速建立全局认知，也让内部与外部的 Code Agent 通过结构化表示可靠消费。',
        dfHumanLabel: '人类可读形态',
        humanChips: ['图', '文', '表', '文档'],
        dfMachineLabel: '机器可消费形态',
        machineChips: ['知识图谱', '范式', '模板'],
        whoTitle: '谁在读 Code Scalpel？',
        whoSub: '同一份代码事实，被两类一等读者同时消费。为它们服务的方式不同，事实却完全一致。',
        keyCaps: '关键能力',
        humanTitle: '人类工程师',
        humanDesc: '即使没有任何项目背景，也能通过图、文、表与文档，快速建立对陌生仓库的全局认知与阅读路径。',
        humanF1: '项目 Profile 深度画像',
        humanF2: '架构图谱与调用链路',
        humanF3: '新人阅读路径',
        agentDesc: '内部 Agent 与外部 Code Agent，通过结构化、可查询的表示，消费与人类完全一致的同一份事实。',
        agentF1: '实体 · 类型 · 关系知识图谱',
        agentF2: '可复用范式与模板',
        agentF3: '跨项目复用',
        capTitle: '围绕代码仓库的三大能力',
        capSub: '从解读一个陌生仓库，到评估它的健康度，再到在它之上迭代——一条连贯的工作流。',
        cap1Kicker: '能力 01',
        cap1Title: '架构解读',
        cap1Desc: '把一个陌生仓库拆解成可读的结构：项目定位、架构总览、模块与结构地图、对外接口与边界、核心运行链路，以及为新人准备的阅读路径。',
        cap1F1: '大纲 · 结构地图 · 调用热点',
        cap1F2: '模块耦合 · 复杂度 · 维护风险',
        cap1F3: '可继续深挖的问题清单',
        cap2Kicker: '能力 02',
        cap2Title: '评估与推荐',
        cap2Desc: '以实体、类型与关系构成的知识图谱为底座，度量结构健康度、追踪依赖与影响范围，并给出可执行的改进建议。',
        cap2F1: '131 个实体 · 按类型与关系检索',
        cap2F2: '入边 / 出边与源码位置追溯',
        cap2F3: '变更影响与风险评估',
        cap3Kicker: '能力 03',
        cap3Title: '重构与生成',
        cap3Desc: '在既有项目上迭代重构，或从零生成新项目。人类在 Studio 中与助手协作，Agent 通过技能、工作流与记忆自主执行。',
        cap3F1: 'Code · Doc · Draw 一体工作台',
        cap3F2: 'AI 协作，按选区精准修订',
        cap3F3: '技能 · 工作流 · 记忆驱动',
        diaDesc: '同一套事实，多种图形语言。把架构、流程与关系渲染成可读的图，源码与预览实时对照。',
        tackTitle: 'Tack · Agent 控制台',
        tackDesc: '让 Agent 拥有角色、边界与自主决策能力。技能携带角色提示、允许工具与行为，配合工作流、记忆与钩子协同工作。',
        tackSkills: '22 个自由式技能',
        tackTools: '可授权工具集',
        tackWorkflows: '多步编排',
        tackMemory: '长期记忆',
        tackHooks: '事件钩子',
        tackLlm: '模型配置',
        platTitle: '平台一览',
        platSub: '围绕代码资产的一整套模块——每一个都同时为人与 Agent 提供双形态产出。',
        platCode: 'Codesets、项目 Profile、源码与图谱，仓库理解的起点。',
        platArticles: '文档集合，把分析沉淀为可阅读、可维护的知识。',
        platDiagrams: '七种图形引擎，把结构与关系可视化。',
        platTack: 'Agent 控制台：技能、工具、工作流、记忆与钩子。',
        platMonitor: '执行层：分析任务、生成运行、Agent 会话与服务健康。',
        platMarket: '共享社区资产，在 Studio 一体工作台中创作。',
        closeEyebrow: '使命',
        closeTitleA: '让人与 Agent 都能更快、更系统、',
        closeTitleB: '更可靠地读懂代码。',
        closeDesc: '当生成速度不再等待逐行审阅，代码资产需要一层结构化的理解。这，就是 Code Scalpel。',
        closeCta1: '浏览 Codesets 与图谱',
        closeCta2: '阅读设计理念',
        footTagline: '面向 Code Agent 时代的代码智能层。让人与 Agent 都读得懂代码。',
        footProduct: '产品',
        footHuman: '面向人类',
        footHuman1: '项目 Profile',
        footHuman2: '架构图谱',
        footHuman3: '阅读路径',
        footAgent: '面向 Agent',
        footAgent1: '知识图谱',
        footAgent2: '范式与模板',
        footAgent3: '复用',
        footMotto: '一个事实，两种形态 —— 缺一不可。',
    },
    en: {
        langToggle: '中文',
        navDocs: 'Docs',
        navOpen: 'Open Code Scalpel',
        heroBadge: 'The code intelligence layer for the Code-Agent era',
        heroTitleA: 'Read · Evaluate · Refactor',
        heroTitleB: 'every code repository',
        heroSub1: 'AI now generates and iterates code faster than ever. Code Scalpel lets ',
        heroBoldHuman: 'humans',
        heroSub2: ' and ',
        heroBoldAgent: 'agents',
        heroSub3: ' understand, evaluate, and refactor any codebase — faster, more systematically, and more reliably.',
        heroCta1: 'Browse Codesets',
        heroCta2: 'View a sample Profile',
        dfEyebrow: 'One truth · Two forms',
        dfTitle1: 'Every core output exists in both a ',
        dfHuman: '“human-readable”',
        dfMid: ' and a ',
        dfMachine: '“machine-consumable”',
        dfEnd: ' form — neither can be missing.',
        dfDesc: 'The same facts serve two kinds of readers: helping people with no prior context build a global understanding fast, while letting internal and external Code Agents consume them reliably through structured representations.',
        dfHumanLabel: 'Human-readable form',
        humanChips: ['Diagram', 'Text', 'Table', 'Docs'],
        dfMachineLabel: 'Machine-consumable form',
        machineChips: ['Knowledge graph', 'Paradigm', 'Template'],
        whoTitle: 'Who reads Code Scalpel?',
        whoSub: 'The same code facts are consumed by two first-class readers. They are served differently, but the facts are identical.',
        keyCaps: 'Key capabilities',
        humanTitle: 'Human engineers',
        humanDesc: 'Even with zero prior context, they build a global understanding and a reading path for an unfamiliar repo through diagrams, text, tables, and docs.',
        humanF1: 'In-depth project Profile',
        humanF2: 'Architecture graph & call chains',
        humanF3: 'Onboarding reading path',
        agentDesc: 'Internal agents and external Code Agents consume the exact same facts as humans, through structured, queryable representations.',
        agentF1: 'Entity · Type · Relation knowledge graph',
        agentF2: 'Reusable paradigms & templates',
        agentF3: 'Cross-project reuse',
        capTitle: 'Three capabilities around every repository',
        capSub: 'From interpreting an unfamiliar repo, to assessing its health, to iterating on top of it — one continuous workflow.',
        cap1Kicker: 'Capability 01',
        cap1Title: 'Architecture interpretation',
        cap1Desc: 'Break an unfamiliar repo into readable structure: positioning, architecture overview, module & structure map, public interfaces & boundaries, core runtime paths, and an onboarding reading path.',
        cap1F1: 'Outline · Structure map · Call hotspots',
        cap1F2: 'Coupling · Complexity · Maintenance risk',
        cap1F3: 'A backlog of open questions to dig into',
        cap2Kicker: 'Capability 02',
        cap2Title: 'Evaluation & recommendation',
        cap2Desc: 'Built on a knowledge graph of entities, types, and relations — measure structural health, trace dependencies and impact, and produce actionable recommendations.',
        cap2F1: '131 entities · queried by type & relation',
        cap2F2: 'Incoming / outgoing edges & source traceability',
        cap2F3: 'Change impact & risk assessment',
        cap3Kicker: 'Capability 03',
        cap3Title: 'Refactoring & generation',
        cap3Desc: 'Iterate on existing projects or generate new ones from scratch. Humans collaborate in Studio; agents execute autonomously via skills, workflows, and memory.',
        cap3F1: 'Unified Code · Doc · Draw workbench',
        cap3F2: 'AI collaboration with selection-precise edits',
        cap3F3: 'Driven by skills · workflows · memory',
        diaDesc: 'The same facts, many graphical languages. Render architecture, flows, and relations into readable diagrams, with live source-and-preview.',
        tackTitle: 'Tack · Agent console',
        tackDesc: 'Give agents a role, boundaries, and autonomous decision-making. Skills carry a role prompt, allowed tools, and behavior, working alongside workflows, memory, and hooks.',
        tackSkills: '22 freeform skills',
        tackTools: 'Grantable toolset',
        tackWorkflows: 'Multi-step orchestration',
        tackMemory: 'Long-term memory',
        tackHooks: 'Event hooks',
        tackLlm: 'Model config',
        platTitle: 'The platform at a glance',
        platSub: 'A full set of modules around your code assets — each delivering dual-form output for both humans and agents.',
        platCode: 'Codesets, project Profiles, source & graph — where repo understanding begins.',
        platArticles: 'Doc collections that turn analysis into readable, maintainable knowledge.',
        platDiagrams: 'Seven diagram engines to visualize structure and relations.',
        platTack: 'Agent console: skills, tools, workflows, memory, and hooks.',
        platMonitor: 'Execution layer: analysis jobs, generation runs, agent sessions, and service health.',
        platMarket: 'Share community assets and create in the unified Studio workbench.',
        closeEyebrow: 'Mission',
        closeTitleA: 'Help humans and agents read code',
        closeTitleB: 'faster, more systematically, more reliably.',
        closeDesc: 'When generation no longer waits for line-by-line review, code assets need a structured layer of understanding. That is Code Scalpel.',
        closeCta1: 'Browse Codesets & graphs',
        closeCta2: 'Read the design philosophy',
        footTagline: 'The code intelligence layer for the Code-Agent era. Code both humans and agents can read.',
        footProduct: 'Product',
        footHuman: 'For humans',
        footHuman1: 'Project Profile',
        footHuman2: 'Architecture graph',
        footHuman3: 'Reading path',
        footAgent: 'For agents',
        footAgent1: 'Knowledge graph',
        footAgent2: 'Paradigms & templates',
        footAgent3: 'Reuse',
        footMotto: 'One truth, two forms — neither can be missing.',
    },
} as const

const FONT_FAMILY = "'Noto Sans SC','Space Grotesk',sans-serif"
const DISPLAY_FONT = "'Space Grotesk','Noto Sans SC',sans-serif"
const MONO_FONT = "'JetBrains Mono',monospace"

function HomeStyles() {
    return (
        <style>{`
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700;900&family=JetBrains+Mono:wght@400;500&display=swap');

html { scroll-behavior: smooth; }
.cs-home, .cs-home * { box-sizing: border-box; }
.cs-home { min-height: 100vh; background: #ffffff; color: #16171A; overflow-x: hidden; font-family: ${FONT_FAMILY}; line-height: 1.6; -webkit-font-smoothing: antialiased; }
.cs-home ::selection { background: #FFD23F; color: #16171A; }
.cs-home a { color: inherit; text-decoration: none; }
.cs-nav-link, .cs-pill, .cs-dark-cta, .cs-card, .cs-soft-link, .cs-footer-link { transition: border-color .18s ease, color .18s ease, background .18s ease, transform .18s ease, box-shadow .18s ease, gap .18s ease; }
.cs-nav-link:hover { background: #F4F5F7; }
.cs-pill:hover { border-color: #16171A; }
.cs-dark-cta:hover { background: #000000; transform: translateY(-1px); }
.cs-hero-primary:hover, .cs-close-primary:hover { transform: translateY(-2px); }
.cs-hero-primary:hover { box-shadow: 0 10px 26px rgba(22,23,26,0.25); }
.cs-soft-link:hover { gap: 12px; }
.cs-card:hover { border-color: #16171A; transform: translateY(-3px); box-shadow: 0 12px 30px rgba(22,23,26,0.08); }
.cs-footer-link:hover { color: #16171A; }
@keyframes csFloat { 0%,100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-16px) rotate(4deg); } }
@keyframes csFloat2 { 0%,100% { transform: translateY(0); } 50% { transform: translateY(12px); } }

@media (max-width: 1120px) {
  .cs-header-inner { padding-left: 24px !important; padding-right: 24px !important; gap: 14px !important; }
  .cs-nav { max-width: 54vw; overflow-x: auto; scrollbar-width: none; }
  .cs-nav::-webkit-scrollbar { display: none; }
  .cs-header-actions { gap: 8px !important; }
}

@media (max-width: 900px) {
  .cs-header-inner { height: auto !important; min-height: 66px; flex-wrap: wrap; padding-top: 10px !important; padding-bottom: 10px !important; }
  .cs-nav { order: 3; width: 100%; max-width: none; padding-bottom: 4px; }
  .cs-section { padding-left: 24px !important; padding-right: 24px !important; }
  .cs-hero-grid, .cs-grid-2, .cs-cap-grid, .cs-platform-grid, .cs-footer-grid { grid-template-columns: 1fr !important; }
  .cs-cap-media-first { order: 0 !important; }
  .cs-cap-copy-second { order: 0 !important; }
  .cs-hero-title { font-size: 40px !important; }
  .cs-section-title { font-size: 34px !important; }
}

@media (max-width: 640px) {
  .cs-section { padding-left: 18px !important; padding-right: 18px !important; }
  .cs-header-inner { padding-left: 18px !important; padding-right: 18px !important; }
  .cs-header-actions { width: 100%; justify-content: space-between; }
  .cs-docs-link { display: none; }
  .cs-hero-title { font-size: 34px !important; }
  .cs-hero-title span { white-space: normal !important; }
  .cs-dual-title, .cs-close-title { font-size: 32px !important; }
  .cs-feature-grid, .cs-tack-grid { grid-template-columns: 1fr !important; }
  .cs-footer-bottom { align-items: flex-start !important; flex-direction: column; }
}
        `}</style>
    )
}

function LogoMark({ size = 32 }: { size?: number }) {
    return (
        <span
            style={{
                width: size,
                height: size,
                borderRadius: size === 32 ? 9 : 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 3px 10px rgba(22,23,26,0.12)',
                overflow: 'hidden',
                background: '#fff',
                flexShrink: 0,
            }}
        >
            <img
                src="/brand-icon.png"
                alt="Code Scalpel"
                draggable={false}
                style={{ display: 'block', width: '100%', height: '100%' }}
            />
        </span>
    )
}

function IconBlock({
    color,
    Icon,
    size = 19,
    iconSize = 12,
}: {
    color: string
    Icon: LucideIcon
    size?: number
    iconSize?: number
}) {
    return (
        <span
            style={{
                width: size,
                height: size,
                borderRadius: size === 19 ? 6 : 10,
                background: color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
            }}
        >
            <Icon size={iconSize} color="#fff" strokeWidth={1.7} />
        </span>
    )
}

function NavLink({
    href,
    label,
    color,
    Icon,
}: {
    href: string
    label: string
    color: string
    Icon: LucideIcon
}) {
    return (
        <a
            href={href}
            className="cs-nav-link"
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                padding: '8px 12px',
                borderRadius: 9,
                fontSize: 14.5,
                fontWeight: 500,
                whiteSpace: 'nowrap',
            }}
        >
            <IconBlock color={color} Icon={Icon} />
            {label}
        </a>
    )
}

function BrowserChrome({ withBar = false }: { withBar?: boolean }) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                height: 40,
                padding: '0 16px',
                borderBottom: '1px solid #EDEFF2',
                background: '#fff',
            }}
        >
            <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#FF5F57' }} />
            <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#FEBC2E' }} />
            <span style={{ width: 11, height: 11, borderRadius: '50%', background: '#28C840' }} />
            {withBar ? (
                <span
                    style={{
                        marginLeft: 12,
                        flex: 1,
                        maxWidth: 260,
                        height: 22,
                        borderRadius: 6,
                        background: '#F4F5F7',
                    }}
                />
            ) : null}
        </div>
    )
}

function ScreenshotFrame({
    src,
    alt,
    withBar = false,
}: {
    src: string
    alt: string
    withBar?: boolean
}) {
    return (
        <div
            style={{
                position: 'relative',
                zIndex: 1,
                borderRadius: 14,
                border: '1px solid #E7E9EC',
                background: '#fff',
                boxShadow: '0 24px 60px rgba(22,23,26,0.14)',
                overflow: 'hidden',
            }}
        >
            <BrowserChrome withBar={withBar} />
            <img src={src} alt={alt} style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
    )
}

function ChipStack({
    items,
    mono = false,
}: {
    items: readonly string[]
    mono?: boolean
}) {
    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {items.map((item) => (
                <span
                    key={item}
                    style={{
                        fontFamily: mono ? MONO_FONT : undefined,
                        fontSize: mono ? 13 : 13.5,
                        fontWeight: mono ? undefined : 500,
                        padding: '6px 13px',
                        borderRadius: 999,
                        background: '#2A2C31',
                        color: '#E7E9EC',
                    }}
                >
                    {item}
                </span>
            ))}
        </div>
    )
}

function FeatureRow({
    children,
    accent = '#16171A',
    background = '#F4F5F7',
    icon,
}: {
    children: ReactNode
    accent?: string
    background?: string
    icon: ReactNode
}) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span
                style={{
                    width: 26,
                    height: 26,
                    borderRadius: 7,
                    background,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: accent,
                    flexShrink: 0,
                }}
            >
                {icon}
            </span>
            <span style={{ fontSize: 16.5, fontWeight: 500 }}>{children}</span>
        </div>
    )
}

function BulletList({ items, color }: { items: readonly string[]; color: string }) {
    return (
        <div style={{ marginTop: 26, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {items.map((item) => (
                <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 11, fontSize: 16 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
                    {item}
                </div>
            ))}
        </div>
    )
}

function PlatformCard({
    color,
    Icon,
    title,
    children,
}: {
    color: string
    Icon: LucideIcon
    title: string
    children: ReactNode
}) {
    return (
        <div
            className="cs-card"
            style={{
                background: '#fff',
                border: '1px solid #E7E9EC',
                borderRadius: 16,
                padding: 26,
            }}
        >
            <IconBlock color={color} Icon={Icon} size={36} iconSize={18} />
            <h3 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 20, margin: '16px 0 8px' }}>{title}</h3>
            <p style={{ fontSize: 14.5, color: '#5B6169', lineHeight: 1.55 }}>{children}</p>
        </div>
    )
}

function Blob({
    color,
    style,
}: {
    color: string
    style: CSSProperties
}) {
    return <div style={{ position: 'absolute', background: color, zIndex: 0, ...style }} />
}

function HeroIllustration() {
    return (
        <div style={{ position: 'relative', width: '100%', aspectRatio: '1.16/1' }}>
            <Blob
                color="#FFD23F"
                style={{
                    right: '2%',
                    bottom: '4%',
                    width: '64%',
                    height: '64%',
                    borderRadius: '47% 53% 60% 40% / 42% 47% 53% 58%',
                    opacity: 1,
                    animation: 'csFloat 9s ease-in-out infinite',
                }}
            />
            <Blob
                color="#22B8FF"
                style={{
                    left: 0,
                    top: '6%',
                    width: '40%',
                    height: '40%',
                    borderRadius: '63% 37% 44% 56% / 49% 60% 40% 51%',
                    opacity: 0.7,
                    animation: 'csFloat2 7s ease-in-out infinite',
                }}
            />
            <svg viewBox="0 0 560 480" width="100%" style={{ position: 'relative', zIndex: 1, overflow: 'visible', display: 'block' }}>
                <rect x="70" y="90" width="360" height="300" rx="26" fill="#fff" stroke="#16171A" strokeWidth="3" />
                <circle cx="100" cy="120" r="5" fill="#16171A" />
                <circle cx="118" cy="120" r="5" fill="none" stroke="#16171A" strokeWidth="2" />
                <circle cx="136" cy="120" r="5" fill="none" stroke="#16171A" strokeWidth="2" />
                <line x1="70" y1="142" x2="430" y2="142" stroke="#16171A" strokeWidth="2.4" />
                <g stroke="#C9CDD3" strokeWidth="8" strokeLinecap="round">
                    <line x1="100" y1="174" x2="252" y2="174" />
                    <line x1="100" y1="198" x2="322" y2="198" />
                    <line x1="130" y1="222" x2="262" y2="222" />
                </g>
                <line x1="90" y1="252" x2="410" y2="252" stroke="#16171A" strokeWidth="2" strokeDasharray="1.5 9" strokeLinecap="round" />
                <g stroke="#16171A" strokeWidth="2.4">
                    <line x1="150" y1="302" x2="235" y2="286" />
                    <line x1="235" y1="286" x2="315" y2="316" />
                    <line x1="150" y1="302" x2="205" y2="354" />
                    <line x1="205" y1="354" x2="315" y2="316" />
                    <line x1="205" y1="354" x2="292" y2="370" />
                    <line x1="315" y1="316" x2="362" y2="352" />
                </g>
                <circle cx="235" cy="286" r="17" fill="#FFD23F" stroke="#16171A" strokeWidth="2.6" />
                <circle cx="315" cy="316" r="20" fill="#22B8FF" stroke="#16171A" strokeWidth="2.6" />
                <circle cx="150" cy="302" r="14" fill="#fff" stroke="#16171A" strokeWidth="2.6" />
                <circle cx="205" cy="354" r="15" fill="#fff" stroke="#16171A" strokeWidth="2.6" />
                <circle cx="292" cy="370" r="12" fill="#34D07A" stroke="#16171A" strokeWidth="2.6" />
                <circle cx="362" cy="352" r="11" fill="#fff" stroke="#16171A" strokeWidth="2.6" />
                <line x1="502" y1="70" x2="360" y2="198" stroke="#16171A" strokeWidth="13" strokeLinecap="round" />
                <line x1="500" y1="72" x2="440" y2="126" stroke="#FFD23F" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M360 198 L320 234 L352 208 Z" fill="#16171A" />
                <path d="M474 214 l6 17 l17 6 l-17 6 l-6 17 l-6 -17 l-17 -6 l17 -6 z" fill="#16171A" />
                <circle cx="118" cy="66" r="6" fill="#22B8FF" />
                <circle cx="452" cy="392" r="7" fill="#34D07A" />
            </svg>
        </div>
    )
}

export default function Home() {
    const [lang, setLang] = useState<Language>('zh')
    const t = DICT[lang]

    return (
        <main className="cs-home">
            <HomeStyles />

            <header
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 50,
                    background: 'rgba(255,255,255,0.88)',
                    backdropFilter: 'blur(12px)',
                    borderBottom: '1px solid #EDEFF2',
                }}
            >
                <div
                    className="cs-header-inner"
                    style={{
                        maxWidth: 1240,
                        margin: '0 auto',
                        padding: '0 40px',
                        height: 66,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 24,
                    }}
                >
                    <a href="#top" style={{ display: 'flex', alignItems: 'center', gap: 11, flexShrink: 0 }}>
                        <LogoMark />
                        <span style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 19, letterSpacing: '-0.02em' }}>
                            Code Scalpel
                        </span>
                    </a>

                    <nav className="cs-nav" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <NavLink href="#capabilities" label="Code" color="#3B82F6" Icon={Code2} />
                        <NavLink href="#platform" label="Articles" color="#10B981" Icon={FileText} />
                        <NavLink href="#diagrams" label="Diagrams" color="#8B5CF6" Icon={Network} />
                        <NavLink href="#tack" label="Tack" color="#F43F5E" Icon={Zap} />
                        <NavLink href="#platform" label="Monitor" color="#14B8A6" Icon={Activity} />
                        <NavLink href="#platform" label="Market" color="#EC4899" Icon={LayoutGrid} />
                        <NavLink href="#platform" label="Studio" color="#64748B" Icon={PenTool} />
                    </nav>

                    <div className="cs-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 13, flexShrink: 0 }}>
                        <button
                            type="button"
                            className="cs-pill"
                            onClick={() => setLang((current) => (current === 'zh' ? 'en' : 'zh'))}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                background: 'none',
                                border: '1px solid #E7E9EC',
                                borderRadius: 999,
                                padding: '7px 13px',
                                fontSize: 13,
                                fontWeight: 600,
                                color: '#16171A',
                                cursor: 'pointer',
                                fontFamily: 'inherit',
                            }}
                        >
                            <Globe2 size={14} strokeWidth={1.5} />
                            {t.langToggle}
                        </button>
                        <a href="#top" className="cs-docs-link" style={{ fontSize: 14.5, fontWeight: 500, color: '#5B6169' }}>
                            {t.navDocs}
                        </a>
                        <a
                            href="#capabilities"
                            className="cs-dark-cta"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 7,
                                background: '#16171A',
                                color: '#fff',
                                fontSize: 14,
                                fontWeight: 600,
                                padding: '9px 17px',
                                borderRadius: 999,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {t.navOpen}
                            <ArrowRight size={13} strokeWidth={1.9} />
                        </a>
                    </div>
                </div>
            </header>

            <section
                id="top"
                className="cs-section cs-hero-grid"
                style={{
                    maxWidth: 1240,
                    margin: '0 auto',
                    padding: '78px 40px 40px',
                    display: 'grid',
                    gridTemplateColumns: '1.02fr 0.98fr',
                    gap: 40,
                    alignItems: 'center',
                }}
            >
                <div>
                    <div
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 9,
                            padding: '7px 14px',
                            borderRadius: 999,
                            background: '#F4F5F7',
                            fontSize: 13,
                            fontWeight: 600,
                            color: '#5B6169',
                            marginBottom: 26,
                        }}
                    >
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#E85F2A' }} />
                        {t.heroBadge}
                    </div>
                    <h1
                        className="cs-hero-title"
                        style={{
                            fontFamily: DISPLAY_FONT,
                            fontWeight: 700,
                            fontSize: 54,
                            lineHeight: 1.12,
                            letterSpacing: '-0.02em',
                            color: '#16171A',
                        }}
                    >
                        <span style={{ whiteSpace: 'nowrap' }}>{t.heroTitleA}</span>
                        <br />
                        {t.heroTitleB}
                    </h1>
                    <p style={{ marginTop: 26, fontSize: 18.5, lineHeight: 1.62, color: '#5B6169', maxWidth: 520 }}>
                        {t.heroSub1}
                        <b style={{ color: '#16171A', fontWeight: 700 }}>{t.heroBoldHuman}</b>
                        {t.heroSub2}
                        <b style={{ color: '#16171A', fontWeight: 700 }}>{t.heroBoldAgent}</b>
                        {t.heroSub3}
                    </p>
                    <div style={{ marginTop: 34, display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
                        <a
                            href="#capabilities"
                            className="cs-hero-primary"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 9,
                                background: '#16171A',
                                color: '#fff',
                                fontSize: 16,
                                fontWeight: 600,
                                padding: '15px 26px',
                                borderRadius: 999,
                                boxShadow: '0 6px 18px rgba(22,23,26,0.18)',
                                transition: 'transform .18s ease, box-shadow .18s ease',
                            }}
                        >
                            <IconBlock color="#3B82F6" Icon={Code2} size={20} iconSize={12} />
                            {t.heroCta1}
                        </a>
                        <a
                            href="#capabilities"
                            className="cs-soft-link"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700, color: '#16171A' }}
                        >
                            {t.heroCta2}
                            <ArrowRight size={15} strokeWidth={1.9} />
                        </a>
                    </div>
                </div>

                <HeroIllustration />
            </section>

            <section style={{ background: '#16171A', color: '#fff', marginTop: 48 }}>
                <div
                    className="cs-section cs-grid-2"
                    style={{
                        maxWidth: 1240,
                        margin: '0 auto',
                        padding: '74px 40px',
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 56,
                        alignItems: 'center',
                    }}
                >
                    <div>
                        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.14em', color: '#FFD23F', textTransform: 'uppercase', marginBottom: 20 }}>
                            {t.dfEyebrow}
                        </div>
                        <h2 className="cs-dual-title" style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 38, lineHeight: 1.22, letterSpacing: '-0.02em' }}>
                            {t.dfTitle1}
                            <span style={{ color: '#FFD23F' }}>{t.dfHuman}</span>
                            {t.dfMid}
                            <span style={{ color: '#22B8FF' }}>{t.dfMachine}</span>
                            {t.dfEnd}
                        </h2>
                        <p style={{ marginTop: 22, fontSize: 16.5, lineHeight: 1.66, color: '#A7ADB5', maxWidth: 520 }}>{t.dfDesc}</p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                        <div style={{ border: '1px solid #2B2D32', borderRadius: 16, padding: '24px 26px', background: '#1C1D21' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 14 }}>
                                <span style={{ width: 34, height: 34, borderRadius: 9, background: '#FFD23F', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16171A' }}>
                                    <Users size={18} strokeWidth={1.8} />
                                </span>
                                <span style={{ fontWeight: 700, fontSize: 17 }}>{t.dfHumanLabel}</span>
                            </div>
                            <ChipStack items={t.humanChips} />
                        </div>
                        <div style={{ border: '1px solid #2B2D32', borderRadius: 16, padding: '24px 26px', background: '#1C1D21' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 14 }}>
                                <span style={{ width: 34, height: 34, borderRadius: 9, background: '#22B8FF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16171A' }}>
                                    <Network size={18} strokeWidth={1.8} />
                                </span>
                                <span style={{ fontWeight: 700, fontSize: 17 }}>{t.dfMachineLabel}</span>
                            </div>
                            <ChipStack items={t.machineChips} mono />
                        </div>
                    </div>
                </div>
            </section>

            <section className="cs-section" style={{ maxWidth: 1240, margin: '0 auto', padding: '88px 40px 20px' }}>
                <h2 className="cs-section-title" style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 40, letterSpacing: '-0.025em', marginBottom: 14 }}>
                    {t.whoTitle}
                </h2>
                <p style={{ fontSize: 17, color: '#5B6169', maxWidth: 620, marginBottom: 52 }}>{t.whoSub}</p>

                <div className="cs-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 44 }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20, marginBottom: 26 }}>
                            <div style={{ position: 'relative', flexShrink: 0, width: 92, height: 82 }}>
                                <div
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        background: '#FFD23F',
                                        borderRadius: '52% 48% 57% 43% / 48% 53% 47% 52%',
                                    }}
                                />
                                <svg viewBox="0 0 60 60" width="92" height="82" style={{ position: 'relative', zIndex: 1 }} fill="none">
                                    <circle cx="24" cy="21" r="9" stroke="#16171A" strokeWidth="2.4" />
                                    <path d="M11 47 Q24 33 37 47" stroke="#16171A" strokeWidth="2.4" strokeLinecap="round" />
                                    <rect x="34" y="24" width="17" height="22" rx="2.5" fill="#fff" stroke="#16171A" strokeWidth="2.2" />
                                    <path d="M38 30h9M38 35h9M38 40h6" stroke="#16171A" strokeWidth="1.8" strokeLinecap="round" />
                                </svg>
                            </div>
                            <div>
                                <h3 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 26, letterSpacing: '-0.01em' }}>{t.humanTitle}</h3>
                                <p style={{ marginTop: 8, fontSize: 16, lineHeight: 1.6, color: '#5B6169' }}>{t.humanDesc}</p>
                            </div>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: '#9AA0A8', textTransform: 'uppercase', marginBottom: 16 }}>
                            {t.keyCaps}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <FeatureRow icon={<BookOpen size={15} strokeWidth={1.6} />}>{t.humanF1}</FeatureRow>
                            <FeatureRow icon={<GitBranch size={15} strokeWidth={1.6} />}>{t.humanF2}</FeatureRow>
                            <FeatureRow icon={<FileText size={15} strokeWidth={1.6} />}>{t.humanF3}</FeatureRow>
                        </div>
                    </div>

                    <div>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20, marginBottom: 26 }}>
                            <div style={{ position: 'relative', flexShrink: 0, width: 92, height: 82 }}>
                                <div
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        background: '#22B8FF',
                                        borderRadius: '57% 43% 47% 53% / 52% 47% 53% 48%',
                                    }}
                                />
                                <svg viewBox="0 0 60 60" width="92" height="82" style={{ position: 'relative', zIndex: 1 }} fill="none">
                                    <circle cx="18" cy="20" r="6.5" fill="#fff" stroke="#16171A" strokeWidth="2.4" />
                                    <circle cx="42" cy="16" r="6.5" fill="#fff" stroke="#16171A" strokeWidth="2.4" />
                                    <circle cx="38" cy="42" r="6.5" fill="#fff" stroke="#16171A" strokeWidth="2.4" />
                                    <circle cx="16" cy="43" r="5" fill="#16171A" />
                                    <path d="M24 19 L35.5 16.6 M22.5 24 L34 38 M23 43 L31.5 42.5 M37 22 L38 35.5" stroke="#16171A" strokeWidth="2" />
                                </svg>
                            </div>
                            <div>
                                <h3 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 26, letterSpacing: '-0.01em' }}>LLM Agents</h3>
                                <p style={{ marginTop: 8, fontSize: 16, lineHeight: 1.6, color: '#5B6169' }}>{t.agentDesc}</p>
                            </div>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: '#9AA0A8', textTransform: 'uppercase', marginBottom: 16 }}>
                            {t.keyCaps}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <FeatureRow accent="#0B7FC4" background="#EAF6FF" icon={<Network size={15} strokeWidth={1.6} />}>
                                {t.agentF1}
                            </FeatureRow>
                            <FeatureRow accent="#0B7FC4" background="#EAF6FF" icon={<LayoutGrid size={15} strokeWidth={1.6} />}>
                                {t.agentF2}
                            </FeatureRow>
                            <FeatureRow accent="#0B7FC4" background="#EAF6FF" icon={<ArrowRight size={15} strokeWidth={1.6} />}>
                                {t.agentF3}
                            </FeatureRow>
                        </div>
                    </div>
                </div>
            </section>

            <section id="capabilities" className="cs-section" style={{ maxWidth: 1240, margin: '0 auto', padding: '96px 40px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
                    <IconBlock color="#3B82F6" Icon={Code2} size={36} iconSize={19} />
                    <h2 className="cs-section-title" style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 40, letterSpacing: '-0.025em' }}>
                        {t.capTitle}
                    </h2>
                </div>
                <p style={{ fontSize: 17, color: '#5B6169', maxWidth: 620, marginBottom: 64 }}>{t.capSub}</p>

                <div className="cs-cap-grid" style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: 64, alignItems: 'center', marginBottom: 104 }}>
                    <div>
                        <div style={{ fontFamily: DISPLAY_FONT, fontSize: 14, fontWeight: 700, color: '#3B82F6', letterSpacing: '0.08em', marginBottom: 16 }}>
                            {t.cap1Kicker}
                        </div>
                        <h3 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 34, lineHeight: 1.18, letterSpacing: '-0.02em' }}>{t.cap1Title}</h3>
                        <p style={{ marginTop: 18, fontSize: 17.5, lineHeight: 1.62, color: '#5B6169' }}>{t.cap1Desc}</p>
                        <BulletList color="#3B82F6" items={[t.cap1F1, t.cap1F2, t.cap1F3]} />
                    </div>
                    <div style={{ position: 'relative' }}>
                        <Blob
                            color="#FFD23F"
                            style={{
                                right: '-3%',
                                top: '-6%',
                                width: '46%',
                                height: '60%',
                                borderRadius: '52% 48% 60% 40% / 45% 50% 50% 55%',
                                opacity: 0.7,
                            }}
                        />
                        <ScreenshotFrame src="/homepage-design/profile.png" alt="Project profile" withBar />
                    </div>
                </div>

                <div className="cs-cap-grid" style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: 64, alignItems: 'center', marginBottom: 104 }}>
                    <div className="cs-cap-media-first" style={{ position: 'relative', order: 1 }}>
                        <Blob
                            color="#22B8FF"
                            style={{
                                left: '-4%',
                                bottom: '-6%',
                                width: '46%',
                                height: '58%',
                                borderRadius: '58% 42% 47% 53% / 52% 45% 55% 48%',
                                opacity: 0.7,
                            }}
                        />
                        <ScreenshotFrame src="/homepage-design/graph.png" alt="Knowledge graph" withBar />
                    </div>
                    <div className="cs-cap-copy-second" style={{ order: 2 }}>
                        <div style={{ fontFamily: DISPLAY_FONT, fontSize: 14, fontWeight: 700, color: '#22B8FF', letterSpacing: '0.08em', marginBottom: 16 }}>
                            {t.cap2Kicker}
                        </div>
                        <h3 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 34, lineHeight: 1.18, letterSpacing: '-0.02em' }}>{t.cap2Title}</h3>
                        <p style={{ marginTop: 18, fontSize: 17.5, lineHeight: 1.62, color: '#5B6169' }}>{t.cap2Desc}</p>
                        <BulletList color="#22B8FF" items={[t.cap2F1, t.cap2F2, t.cap2F3]} />
                    </div>
                </div>

                <div className="cs-cap-grid" style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: 64, alignItems: 'center' }}>
                    <div>
                        <div style={{ fontFamily: DISPLAY_FONT, fontSize: 14, fontWeight: 700, color: '#34C759', letterSpacing: '0.08em', marginBottom: 16 }}>
                            {t.cap3Kicker}
                        </div>
                        <h3 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 34, lineHeight: 1.18, letterSpacing: '-0.02em' }}>{t.cap3Title}</h3>
                        <p style={{ marginTop: 18, fontSize: 17.5, lineHeight: 1.62, color: '#5B6169' }}>{t.cap3Desc}</p>
                        <BulletList color="#34C759" items={[t.cap3F1, t.cap3F2, t.cap3F3]} />
                    </div>
                    <div style={{ position: 'relative' }}>
                        <Blob
                            color="#34D07A"
                            style={{
                                right: '-3%',
                                bottom: '-6%',
                                width: '44%',
                                height: '58%',
                                borderRadius: '52% 48% 40% 60% / 55% 45% 55% 45%',
                                opacity: 0.7,
                            }}
                        />
                        <ScreenshotFrame src="/homepage-design/studio.png" alt="Studio workbench" withBar />
                    </div>
                </div>
            </section>

            <section id="diagrams" style={{ background: '#F7F8F9', marginTop: 96, borderTop: '1px solid #EDEFF2', borderBottom: '1px solid #EDEFF2' }}>
                <div
                    className="cs-section cs-grid-2"
                    style={{
                        maxWidth: 1240,
                        margin: '0 auto',
                        padding: '84px 40px',
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 64,
                        alignItems: 'center',
                    }}
                >
                    <div style={{ position: 'relative' }}>
                        <Blob
                            color="#8B5CF6"
                            style={{
                                left: '-4%',
                                top: '-8%',
                                width: '42%',
                                height: '56%',
                                borderRadius: '56% 44% 47% 53% / 50% 48% 52% 50%',
                                opacity: 0.7,
                            }}
                        />
                        <ScreenshotFrame src="/homepage-design/diagram.png" alt="Diagrams" />
                    </div>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                            <IconBlock color="#8B5CF6" Icon={Network} size={34} iconSize={17} />
                            <h2 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 32, letterSpacing: '-0.02em' }}>Diagrams</h2>
                        </div>
                        <p style={{ fontSize: 17.5, lineHeight: 1.62, color: '#5B6169', marginBottom: 26 }}>{t.diaDesc}</p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                            {['Mermaid', 'PlantUML', 'D2', 'Graphviz', 'Markmap', 'Excalidraw', 'draw.io'].map((engine) => (
                                <span key={engine} style={{ fontSize: 14.5, fontWeight: 600, padding: '9px 16px', borderRadius: 10, background: '#fff', border: '1px solid #E7E9EC' }}>
                                    {engine}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <section
                id="tack"
                className="cs-section cs-grid-2"
                style={{
                    maxWidth: 1240,
                    margin: '0 auto',
                    padding: '88px 40px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 64,
                    alignItems: 'center',
                }}
            >
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                        <IconBlock color="#F43F5E" Icon={Zap} size={34} iconSize={17} />
                        <h2 style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 32, letterSpacing: '-0.02em' }}>{t.tackTitle}</h2>
                    </div>
                    <p style={{ fontSize: 17.5, lineHeight: 1.62, color: '#5B6169', marginBottom: 28 }}>{t.tackDesc}</p>
                    <div className="cs-tack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        {[
                            ['Skills', t.tackSkills],
                            ['Tools', t.tackTools],
                            ['Workflows', t.tackWorkflows],
                            ['Memory', t.tackMemory],
                            ['Hooks', t.tackHooks],
                            ['LLM Config', t.tackLlm],
                        ].map(([title, description]) => (
                            <div key={title} style={{ border: '1px solid #E7E9EC', borderRadius: 12, padding: '16px 18px' }}>
                                <div style={{ fontWeight: 700, fontSize: 16 }}>{title}</div>
                                <div style={{ fontSize: 13.5, color: '#8A9099', marginTop: 4 }}>{description}</div>
                            </div>
                        ))}
                    </div>
                </div>
                <div style={{ position: 'relative' }}>
                    <Blob
                        color="#FFD23F"
                        style={{
                            right: '-4%',
                            bottom: '-8%',
                            width: '44%',
                            height: '56%',
                            borderRadius: '52% 48% 57% 43% / 48% 53% 47% 52%',
                            opacity: 0.7,
                        }}
                    />
                    <ScreenshotFrame src="/homepage-design/skills.png" alt="Agent skills" />
                </div>
            </section>

            <section id="platform" style={{ background: '#F7F8F9', borderTop: '1px solid #EDEFF2' }}>
                <div className="cs-section" style={{ maxWidth: 1240, margin: '0 auto', padding: '88px 40px' }}>
                    <h2 className="cs-section-title" style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 40, letterSpacing: '-0.025em', marginBottom: 14 }}>
                        {t.platTitle}
                    </h2>
                    <p style={{ fontSize: 17, color: '#5B6169', maxWidth: 620, marginBottom: 48 }}>{t.platSub}</p>
                    <div className="cs-platform-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 20 }}>
                        <PlatformCard color="#3B82F6" Icon={Code2} title="Code">
                            {t.platCode}
                        </PlatformCard>
                        <PlatformCard color="#10B981" Icon={FileText} title="Articles">
                            {t.platArticles}
                        </PlatformCard>
                        <PlatformCard color="#8B5CF6" Icon={Network} title="Diagrams">
                            {t.platDiagrams}
                        </PlatformCard>
                        <PlatformCard color="#F43F5E" Icon={Zap} title="Tack">
                            {t.platTack}
                        </PlatformCard>
                        <PlatformCard color="#14B8A6" Icon={Activity} title="Monitor">
                            {t.platMonitor}
                        </PlatformCard>
                        <PlatformCard color="#EC4899" Icon={LayoutGrid} title="Market · Studio">
                            {t.platMarket}
                        </PlatformCard>
                    </div>
                </div>
            </section>

            <section style={{ background: '#16171A', color: '#fff' }}>
                <div className="cs-section" style={{ maxWidth: 1040, margin: '0 auto', padding: '100px 40px', textAlign: 'center' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.16em', color: '#FFD23F', textTransform: 'uppercase', marginBottom: 24 }}>
                        {t.closeEyebrow}
                    </div>
                    <h2 className="cs-close-title" style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 42, lineHeight: 1.28, letterSpacing: '-0.02em' }}>
                        {t.closeTitleA}
                        <br />
                        {t.closeTitleB}
                    </h2>
                    <p style={{ margin: '24px auto 0', fontSize: 17, lineHeight: 1.66, color: '#A7ADB5', maxWidth: 560 }}>{t.closeDesc}</p>
                    <div style={{ marginTop: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, flexWrap: 'wrap' }}>
                        <a
                            href="#top"
                            className="cs-close-primary"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 9,
                                background: '#fff',
                                color: '#16171A',
                                fontSize: 16,
                                fontWeight: 700,
                                padding: '15px 28px',
                                borderRadius: 999,
                                transition: 'transform .18s ease',
                            }}
                        >
                            {t.closeCta1}
                            <ArrowRight size={14} strokeWidth={1.9} />
                        </a>
                        <a href="#top" style={{ fontSize: 16, fontWeight: 600, color: '#E7E9EC', borderBottom: '1px solid #4A4D53', paddingBottom: 2 }}>
                            {t.closeCta2}
                        </a>
                    </div>
                </div>
            </section>

            <footer style={{ background: '#fff', borderTop: '1px solid #EDEFF2' }}>
                <div
                    className="cs-section cs-footer-grid"
                    style={{
                        maxWidth: 1240,
                        margin: '0 auto',
                        padding: '56px 40px 40px',
                        display: 'grid',
                        gridTemplateColumns: '1.4fr 1fr 1fr 1fr',
                        gap: 40,
                    }}
                >
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                            <LogoMark size={28} />
                            <span style={{ fontFamily: DISPLAY_FONT, fontWeight: 700, fontSize: 17 }}>Code Scalpel</span>
                        </div>
                        <p style={{ fontSize: 14.5, color: '#8A9099', lineHeight: 1.6, maxWidth: 300 }}>{t.footTagline}</p>
                    </div>
                    <FooterColumn title={t.footProduct} links={[['Code', '#capabilities'], ['Diagrams', '#diagrams'], ['Tack', '#tack'], ['Monitor · Market · Studio', '#platform']]} />
                    <FooterColumn title={t.footHuman} links={[[t.footHuman1, '#capabilities'], [t.footHuman2, '#capabilities'], [t.footHuman3, '#capabilities']]} />
                    <FooterColumn title={t.footAgent} links={[[t.footAgent1, '#capabilities'], [t.footAgent2, '#capabilities'], [t.footAgent3, '#capabilities']]} />
                </div>
                <div
                    className="cs-section cs-footer-bottom"
                    style={{
                        maxWidth: 1240,
                        margin: '0 auto',
                        padding: '22px 40px 40px',
                        borderTop: '1px solid #EDEFF2',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                    }}
                >
                    <span style={{ fontSize: 13.5, color: '#9AA0A8' }}>© 2026 Code Scalpel</span>
                    <span style={{ fontSize: 13.5, color: '#9AA0A8' }}>{t.footMotto}</span>
                </div>
            </footer>
        </main>
    )
}

function FooterColumn({ title, links }: { title: string; links: readonly (readonly [string, string])[] }) {
    return (
        <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#16171A', marginBottom: 16 }}>{title}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 14.5, color: '#5B6169' }}>
                {links.map(([label, href]) => (
                    <a key={label} className="cs-footer-link" href={href}>
                        {label}
                    </a>
                ))}
            </div>
        </div>
    )
}
