import type { ReactNode } from 'react'

export type NavIconProps = {
    className?: string
}

export type NavIconComponent = (props: NavIconProps) => JSX.Element

export const navIconAccents = {
    code: '#5B7C99',
    article: '#B57E5C',
    diagram: '#4E938B',
    skills: '#8A77A8',
    tack: '#B89150',
    tasks: '#B36E73',
    market: '#7C9B66',
    workbench: '#6F7E8A',
} as const

function Glyph({ className, children }: NavIconProps & { children: ReactNode }) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="none"
            focusable="false"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
        >
            {children}
        </svg>
    )
}

export function CodeNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <path d="M10 8.5 6 12l4 3.5" />
            <path d="M14 8.5 18 12l-4 3.5" />
            <path d="m13 7.5-2 9" />
        </Glyph>
    )
}

export function ArticleNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <path d="M8.2 5h5.2L17 8.6v9.2c0 .8-.7 1.5-1.5 1.5H8.2c-.8 0-1.5-.7-1.5-1.5V6.5c0-.8.7-1.5 1.5-1.5Z" />
            <path d="M13.2 5.1v3.7H17" />
            <path d="M10 12.4h4.2" />
            <path d="M10 15.2h3.3" />
        </Glyph>
    )
}

export function DiagramNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <path d="M8 16v-4" />
            <path d="M12 16V8" />
            <path d="M16 16v-6" />
        </Glyph>
    )
}

export function SkillsNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <path d="M8.2 7.2h2.4a1.9 1.9 0 1 1 2.8 0h2.4c1 0 1.8.8 1.8 1.8v2.3h-1.1a1.9 1.9 0 0 0 0 3.8h1.1v1.9c0 1-.8 1.8-1.8 1.8H8.2c-1 0-1.8-.8-1.8-1.8V9c0-1 .8-1.8 1.8-1.8Z" />
        </Glyph>
    )
}

export function TackNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <path d="M6 9h3" />
            <path d="M13 9h5" />
            <circle cx="11" cy="9" r="2" />
            <path d="M6 15h7" />
            <path d="M17 15h1" />
            <circle cx="15" cy="15" r="2" />
        </Glyph>
    )
}

export function TasksNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <rect x="6" y="6" width="12" height="12" rx="3" />
            <path d="m9.5 12.5 2 2 3.8-4" />
        </Glyph>
    )
}

export function MarketNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <circle cx="12" cy="12" r="7" />
            <path d="M12 5a11 11 0 0 1 0 14" />
            <path d="M12 5a11 11 0 0 0 0 14" />
            <path d="M5 12h14" />
        </Glyph>
    )
}

export function WorkbenchNavIcon({ className }: NavIconProps) {
    return (
        <Glyph className={className}>
            <rect x="5" y="5" width="14" height="14" rx="3" />
            <path d="M10 5v14" />
            <path d="M10 12h9" />
        </Glyph>
    )
}
