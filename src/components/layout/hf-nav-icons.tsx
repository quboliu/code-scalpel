import type { ReactNode } from 'react'

export type NavIconProps = {
    className?: string
}

export type NavIconComponent = (props: NavIconProps) => JSX.Element

function FilledIcon({
    className,
    children,
    viewBox = '0 0 24 24',
}: NavIconProps & {
    children: ReactNode
    viewBox?: string
}) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="currentColor"
            focusable="false"
            height="1em"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            viewBox={viewBox}
            width="1em"
        >
            {children}
        </svg>
    )
}

export function CodeNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className}>
            <path
                d="M20.23 7.24 12 12 3.77 7.24c.17-.3.41-.55.7-.71L11 2.76c.62-.35 1.38-.35 2 0l6.53 3.77c.29.17.53.42.7.71Z"
                opacity=".25"
            />
            <path
                d="M12 12v9.5c-.32 0-.63-.07-.91-.21L4.5 17.48a2 2 0 0 1-1-1.73v-7.5c0-.35.09-.7.27-1.01L12 12Z"
                opacity=".5"
            />
            <path d="M20.5 8.25v7.5a2 2 0 0 1-1 1.73l-6.62 3.82c-.28.13-.58.2-.88.2V12l8.23-4.76c.18.31.27.66.27 1.01Z" />
        </FilledIcon>
    )
}

export function ArticleNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className} viewBox="0 0 16 16">
            <path
                d="m2.28 3.7-.3.16a.67.67 0 0 0-.34.58v8.73c0 .1.03.2.08.3.06.1.14.18.24.24.1.05.2.08.32.08.1 0 .2-.02.3-.07l.22-.12a5.33 5.33 0 0 1 5.15.1.67.67 0 0 0 .66 0 5.33 5.33 0 0 1 5.33 0 .67.67 0 0 0 1-.58V4.36a.67.67 0 0 0-.34-.5l-.3-.17v7.78a.63.63 0 0 1-.87.59 4.9 4.9 0 0 0-4.35.35l-.65.39a.29.29 0 0 1-.31 0l-.65-.4a4.9 4.9 0 0 0-4.34-.34.63.63 0 0 1-.87-.59V3.7Z"
                opacity=".55"
            />
            <path
                d="M8 3.1a5.99 5.99 0 0 0-5.3-.43.66.66 0 0 0-.42.62v8.18c0 .45.46.76.87.59a4.9 4.9 0 0 1 4.34.35l.65.39c.05.03.1.04.16.04.05 0 .1-.01.15-.04l.65-.4a4.9 4.9 0 0 1 4.35-.34.63.63 0 0 0 .86-.59V3.3a.67.67 0 0 0-.41-.62 5.99 5.99 0 0 0-5.3.43l-.3.17L8 3.1Z"
                opacity=".4"
            />
            <path d="M8.73 4.97a.43.43 0 1 0-.86 0v5.48a.43.43 0 1 0 .86 0V4.97Z" />
        </FilledIcon>
    )
}

export function DiagramNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className} viewBox="0 0 25 25">
            <path
                d="M6.02 14.67v4.31h4.31v-4.31H6.02Zm8.65 0v4.31h4.31v-4.31h-4.31ZM6.02 6.02v4.31h4.31V6.02H6.02Z"
                opacity=".5"
            />
            <path
                d="M3 4.91C3 3.86 3.86 3 4.91 3h6.52c.88 0 1.62.6 1.85 1.41a5.17 5.17 0 0 1 7.31 7.31c.81.23 1.41.97 1.41 1.85v6.52c0 1.05-.86 1.91-1.91 1.91H4.91A1.91 1.91 0 0 1 3 20.09V4.91Zm3.02 1.11v4.31h4.31V6.02H6.02Zm0 12.96v-4.31h4.31v4.31H6.02Zm8.65 0v-4.31h4.31v4.31h-4.31Zm0-10.81a2.16 2.16 0 1 1 4.31 0 2.16 2.16 0 0 1-4.31 0Z"
                opacity=".75"
            />
            <path d="M16.83 6.02a2.16 2.16 0 1 0 0 4.31 2.16 2.16 0 0 0 0-4.31Z" opacity=".25" />
        </FilledIcon>
    )
}

export function SkillsNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className} viewBox="0 0 25 25">
            <ellipse cx="12.5" cy="5" rx="7.5" ry="2" opacity=".25" />
            <path d="M12.5 15C16.64 15 20 14.1 20 13v7c0 1.1-3.36 2-7.5 2S5 21.1 5 20v-7c0 1.1 3.36 2 7.5 2Z" opacity=".5" />
            <path d="M12.5 7C16.64 7 20 6.1 20 5v6.5c0 1.1-3.36 2-7.5 2S5 12.6 5 11.5V5c0 1.1 3.36 2 7.5 2Z" opacity=".5" />
            <path d="M5.24 12C5.08 12.16 5 12.83 5 13c0 1.1 3.36 2 7.5 2s7.5-.9 7.5-2c0-.17-.08-.84-.24-1-.83.86-3.77 1.5-7.26 1.5S6.07 12.86 5.24 12Z" />
        </FilledIcon>
    )
}

export function TackNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className} viewBox="0 0 48 48">
            <path d="M36 4H12a8 8 0 0 0-8 8v24a8 8 0 0 0 8 8h24a8 8 0 0 0 8-8V12a8 8 0 0 0-8-8Z" opacity=".25" />
            <path d="M31 11H17a6 6 0 0 0-6 6v14a6 6 0 0 0 6 6h14a6 6 0 0 0 6-6V17a6 6 0 0 0-6-6Z" opacity=".5" />
            <path d="M27 18h-6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3v-6a3 3 0 0 0-3-3Z" />
        </FilledIcon>
    )
}

export function TasksNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className}>
            <path d="M15.27 18.73A6.73 6.73 0 1 1 22 12a6.74 6.74 0 0 1-6.73 6.73Z" opacity=".5" />
            <path d="M8.73 18.73A6.73 6.73 0 1 1 15.46 12a6.74 6.74 0 0 1-6.73 6.73Z" />
        </FilledIcon>
    )
}

export function MarketNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className} viewBox="0 0 12 13">
            <rect x="2" y="2.5" width="8" height="3.76" rx="1.17" opacity=".4" />
            <rect x="6.22" y="6.73" width="3.78" height="3.76" rx="1.17" opacity=".7" />
            <rect x="2" y="6.73" width="3.78" height="3.76" rx="1.17" opacity=".5" />
        </FilledIcon>
    )
}

export function WorkbenchNavIcon({ className }: NavIconProps) {
    return (
        <FilledIcon className={className} viewBox="0 0 32 32">
            <path d="M29 25H3a1 1 0 1 0 0 2h26a1 1 0 1 0 0-2Z" />
            <path d="M6 22.5h20a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13.5a2 2 0 0 0 2 2ZM7 7h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
            <path d="M6 8a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8Z" opacity=".4" />
        </FilledIcon>
    )
}
