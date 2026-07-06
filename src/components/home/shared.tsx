'use client'

/* eslint-disable @next/next/no-img-element */

import type { CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * Shared visual primitives for the marketing home page (`src/app/page.tsx` and
 * `src/components/home/*Section.tsx`). Kept in one place so every section
 * composes the exact same look instead of re-implementing pill/card/blob
 * markup per section.
 */

export const FONT_BODY = "font-['Noto_Sans_SC','Space_Grotesk',sans-serif]"
export const FONT_DISPLAY = "font-['Space_Grotesk','Noto_Sans_SC',sans-serif]"
export const FONT_MONO = "font-['JetBrains_Mono',monospace]"

/** Exact port of the shared `.cs-nav-link, .cs-pill, .cs-dark-cta, .cs-card, .cs-soft-link, .cs-footer-link` transition rule. */
export const HOVER_TRANSITION =
    '[transition:border-color_180ms_ease,color_180ms_ease,background_180ms_ease,transform_180ms_ease,box-shadow_180ms_ease,gap_180ms_ease]'

// Raw CSS text injected via `dangerouslySetInnerHTML` rather than as a JSX text child.
// `<style>` is an HTML "raw text" element: browsers never decode entities inside it, but
// React's SSR serializer HTML-escapes plain text children (e.g. `&` -> `&amp;`). That
// mismatch between the server-escaped text and the client's unescaped re-render trips a
// hydration error on any character needing escaping (the font `@import` URL has several
// `&`). `dangerouslySetInnerHTML` bypasses text-child escaping entirely on both sides.
const HOME_GLOBAL_CSS = `
@import url(https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700;900&family=JetBrains+Mono:wght@400;500&display=swap);

html { scroll-behavior: smooth; }

@keyframes csFloat { 0%,100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-16px) rotate(4deg); } }
@keyframes csFloat2 { 0%,100% { transform: translateY(0); } 50% { transform: translateY(12px); } }
`

/** Global keyframes + font import that cannot be expressed as Tailwind utility classes. */
export function HomeStyles() {
    return <style dangerouslySetInnerHTML={{ __html: HOME_GLOBAL_CSS }} />
}

export function LogoMark({ size = 32 }: { size?: number }) {
    return (
        <span
            className="flex shrink-0 items-center justify-center overflow-visible bg-transparent"
            style={{ width: size, height: size, borderRadius: size === 32 ? 9 : 8 }}
        >
            <img src="/brand-icon.png" alt="Code Scalpel" draggable={false} className="block h-full w-full object-contain" />
        </span>
    )
}

export function IconBlock({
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
            className="flex shrink-0 items-center justify-center"
            style={{ width: size, height: size, borderRadius: size === 19 ? 6 : 10, background: color }}
        >
            <Icon size={iconSize} color="#fff" strokeWidth={1.7} />
        </span>
    )
}

export function NavLink({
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
            className={cn(
                'flex items-center gap-[7px] whitespace-nowrap rounded-[9px] p-2 px-3 text-[14.5px] font-medium text-inherit no-underline hover:bg-[#F4F5F7]',
                HOVER_TRANSITION
            )}
        >
            <IconBlock color={color} Icon={Icon} />
            {label}
        </a>
    )
}

export function BrowserChrome({ withBar = false }: { withBar?: boolean }) {
    return (
        <div className="flex h-10 items-center gap-[7px] border-b border-[#EDEFF2] bg-white px-4">
            <span className="h-[11px] w-[11px] rounded-full bg-[#FF5F57]" />
            <span className="h-[11px] w-[11px] rounded-full bg-[#FEBC2E]" />
            <span className="h-[11px] w-[11px] rounded-full bg-[#28C840]" />
            {withBar ? <span className="ml-3 h-[22px] max-w-[260px] flex-1 rounded-md bg-[#F4F5F7]" /> : null}
        </div>
    )
}

export function ScreenshotFrame({
    src,
    alt,
    withBar = false,
}: {
    src: string
    alt: string
    withBar?: boolean
}) {
    return (
        <div className="relative z-[1] overflow-hidden rounded-[14px] border border-[#E7E9EC] bg-white shadow-[0_24px_60px_rgba(22,23,26,0.14)]">
            <BrowserChrome withBar={withBar} />
            <img src={src} alt={alt} className="block h-auto w-full" />
        </div>
    )
}

export function ChipStack({
    items,
    mono = false,
}: {
    items: readonly string[]
    mono?: boolean
}) {
    return (
        <div className="flex flex-wrap gap-2">
            {items.map((item) => (
                <span
                    key={item}
                    className={cn(
                        'rounded-full bg-[#2A2C31] px-[13px] py-1.5 text-[#E7E9EC]',
                        mono ? cn(FONT_MONO, 'text-[13px]') : 'text-[13.5px] font-medium'
                    )}
                >
                    {item}
                </span>
            ))}
        </div>
    )
}

export function FeatureRow({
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
        <div className="flex items-center gap-3.5">
            <span
                className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px]"
                style={{ background, color: accent }}
            >
                {icon}
            </span>
            <span className="text-[16.5px] font-medium">{children}</span>
        </div>
    )
}

export function BulletList({ items, color }: { items: readonly string[]; color: string }) {
    return (
        <div className="mt-[26px] flex flex-col gap-3">
            {items.map((item) => (
                <div key={item} className="flex items-center gap-[11px] text-base">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                    {item}
                </div>
            ))}
        </div>
    )
}

export function PlatformCard({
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
            className={cn(
                'rounded-2xl border border-[#E7E9EC] bg-white p-[26px] hover:-translate-y-[3px] hover:border-[#16171A] hover:shadow-[0_12px_30px_rgba(22,23,26,0.08)]',
                HOVER_TRANSITION
            )}
        >
            <IconBlock color={color} Icon={Icon} size={36} iconSize={18} />
            <h3 className={cn(FONT_DISPLAY, 'my-4 mb-2 text-xl font-bold')}>{title}</h3>
            <p className="text-[14.5px] leading-[1.55] text-[#5B6169]">{children}</p>
        </div>
    )
}

export function Blob({ color, style }: { color: string; style: CSSProperties }) {
    return <div className="absolute z-0" style={{ background: color, ...style }} />
}

export function HeroIllustration() {
    return (
        <div className="relative w-full" style={{ aspectRatio: '1.16/1' }}>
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
            <svg viewBox="0 0 560 480" width="100%" className="relative z-[1] block overflow-visible">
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

export function FooterColumn({ title, links }: { title: string; links: readonly (readonly [string, string])[] }) {
    return (
        <div>
            <div className="mb-4 text-[13px] font-bold text-[#16171A]">{title}</div>
            <div className="flex flex-col gap-[11px] text-[14.5px] text-[#5B6169]">
                {links.map(([label, href]) => (
                    <a
                        key={label}
                        href={href}
                        className={cn('text-inherit no-underline hover:text-[#16171A]', HOVER_TRANSITION)}
                    >
                        {label}
                    </a>
                ))}
            </div>
        </div>
    )
}
