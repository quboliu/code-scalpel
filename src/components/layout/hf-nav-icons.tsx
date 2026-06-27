import type { ReactNode } from 'react'

export type NavIconProps = {
    className?: string
}

export type NavIconComponent = (props: NavIconProps) => JSX.Element

function IconFrame({ className, children }: NavIconProps & { children: ReactNode }) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="none"
            focusable="false"
            viewBox="0 0 32 32"
        >
            {children}
        </svg>
    )
}

export function CodeNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#FFF6D7" stroke="#E7D59E" />
            <rect x="8" y="9" width="16" height="5" rx="2.5" fill="#F6C453" stroke="#C98A24" strokeWidth="0.8" />
            <rect x="8" y="16" width="8" height="4.5" rx="2.25" fill="#92D7FF" stroke="#4B9CD3" strokeWidth="0.8" />
            <rect x="18" y="16" width="6" height="4.5" rx="2.25" fill="#AEE7A7" stroke="#62A75C" strokeWidth="0.8" />
            <path d="M13.2 23.4 10.7 21l2.5-2.4" stroke="#5F6470" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M18.8 18.6 21.3 21l-2.5 2.4" stroke="#5F6470" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </IconFrame>
    )
}

export function ArticleNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#F4FBE7" stroke="#D5E4A7" />
            <rect x="8.5" y="7.5" width="13" height="17" rx="3" fill="#DFF2FF" stroke="#9DC6E5" strokeWidth="0.9" />
            <path d="M18.5 7.5v4h3" fill="#B7E1FF" />
            <rect x="11" y="10" width="13" height="16" rx="3" fill="#FFFDF7" stroke="#D7C6A7" strokeWidth="0.9" />
            <path d="M20.5 10v4h3" fill="#F2E4C6" />
            <path d="M14.2 15.4h6.7M14.2 18.5h7.7M14.2 21.6h5.2" stroke="#6B7280" strokeWidth="1.35" strokeLinecap="round" />
            <circle cx="10" cy="23.5" r="2" fill="#F6C453" stroke="#C98A24" strokeWidth="0.8" />
        </IconFrame>
    )
}

export function DiagramNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#EAFBF8" stroke="#B6E4DA" />
            <path d="M11.2 13.4 16 10.2l4.8 3.2M16 10.2v7.4M11.2 18.6 16 21.8l4.8-3.2" stroke="#6B7280" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="16" cy="9.6" r="3.2" fill="#92D7FF" stroke="#3488C2" strokeWidth="0.95" />
            <circle cx="10.8" cy="16" r="3.2" fill="#F6C453" stroke="#C98A24" strokeWidth="0.95" />
            <circle cx="21.2" cy="16" r="3.2" fill="#B7E8AE" stroke="#61A75A" strokeWidth="0.95" />
            <circle cx="16" cy="22.4" r="3.2" fill="#FFC2D1" stroke="#D65B7B" strokeWidth="0.95" />
        </IconFrame>
    )
}

export function SkillsNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#F5ECFF" stroke="#D8C3EF" />
            <rect x="8" y="9" width="7.5" height="6.4" rx="2.2" fill="#C4B5FD" stroke="#8B73D6" strokeWidth="0.85" />
            <rect x="16.5" y="9" width="7.5" height="6.4" rx="2.2" fill="#FBCFE8" stroke="#D65B96" strokeWidth="0.85" />
            <rect x="8" y="16.7" width="7.5" height="6.4" rx="2.2" fill="#A7F3D0" stroke="#44A47D" strokeWidth="0.85" />
            <rect x="16.5" y="16.7" width="7.5" height="6.4" rx="2.2" fill="#FFE08A" stroke="#C98A24" strokeWidth="0.85" />
            <path d="m16 12.4.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9Z" fill="#FFFDF7" stroke="#7C5CCB" strokeWidth="0.8" strokeLinejoin="round" />
            <path d="M23.8 7.7v2.7M22.45 9.05h2.7" stroke="#B579D9" strokeWidth="1.2" strokeLinecap="round" />
        </IconFrame>
    )
}

export function TackNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#FFF1E4" stroke="#EBC49A" />
            <rect x="8.4" y="10" width="15.2" height="13.5" rx="3.2" fill="#FFFDF7" stroke="#D7B58F" strokeWidth="0.9" />
            <path d="M12 15h8M12 19h4.5" stroke="#8A6A4E" strokeWidth="1.35" strokeLinecap="round" />
            <path d="M16 8.3c2.3 0 4.1 1.3 4.1 2.8 0 .9-.6 1.6-1.6 2.1l.8 4.1H12.7l.8-4.1c-1-.5-1.6-1.2-1.6-2.1 0-1.5 1.8-2.8 4.1-2.8Z" fill="#FFB35C" stroke="#C97622" strokeWidth="0.95" strokeLinejoin="round" />
            <path d="M16 17.2v4.4" stroke="#C97622" strokeWidth="1.45" strokeLinecap="round" />
            <circle cx="16" cy="11.5" r="1.4" fill="#FFFDF7" />
        </IconFrame>
    )
}

export function TasksNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#ECFDF3" stroke="#B8E6C8" />
            <rect x="9" y="8.5" width="14" height="17" rx="3.4" fill="#FFFDF7" stroke="#96C7A8" strokeWidth="0.95" />
            <rect x="12.5" y="7" width="7" height="3.8" rx="1.9" fill="#A7F3D0" stroke="#44A47D" strokeWidth="0.85" />
            <path d="m12.2 15.6 1.5 1.4 2.8-3" stroke="#2F8D60" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M18.3 15.6h2.5M12.2 21h1.7M18.3 21h2.5" stroke="#69736D" strokeWidth="1.35" strokeLinecap="round" />
            <circle cx="14.1" cy="21" r="1.45" fill="#F6C453" stroke="#C98A24" strokeWidth="0.75" />
        </IconFrame>
    )
}

export function MarketNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#FFF0F4" stroke="#EAB8C7" />
            <path d="M9 14.2h14l-1.2-4.4H10.2L9 14.2Z" fill="#FFD166" stroke="#C98A24" strokeWidth="0.9" strokeLinejoin="round" />
            <path d="M9.2 14.1c.3 1.4 2.4 1.8 3.3.6.8 1.3 2.9 1.3 3.6 0 .8 1.3 2.9 1.3 3.6 0 .9 1.2 3 .8 3.3-.6" stroke="#A35B1D" strokeWidth="1.05" strokeLinecap="round" />
            <rect x="10" y="16" width="12" height="8" rx="2.4" fill="#FFFDF7" stroke="#D7A0B2" strokeWidth="0.9" />
            <circle cx="13.7" cy="20" r="1.8" fill="#92D7FF" stroke="#3488C2" strokeWidth="0.75" />
            <circle cx="18.4" cy="20" r="1.8" fill="#B7E8AE" stroke="#61A75A" strokeWidth="0.75" />
            <path d="M13 23c1.8-1.2 4.3-1.2 6 0" stroke="#D65B7B" strokeWidth="1.25" strokeLinecap="round" />
        </IconFrame>
    )
}

export function WorkbenchNavIcon({ className }: NavIconProps) {
    return (
        <IconFrame className={className}>
            <rect x="3.5" y="4.5" width="25" height="23" rx="7" fill="#EEF7FF" stroke="#B9D7EE" />
            <rect x="8" y="9" width="16" height="10.8" rx="3.1" fill="#FFFDF7" stroke="#8CB6D6" strokeWidth="0.95" />
            <rect x="10.4" y="11.3" width="5.7" height="6.2" rx="1.6" fill="#92D7FF" stroke="#3488C2" strokeWidth="0.75" />
            <path d="M18.3 12.2h3M18.3 15.1h2.1M14.5 20v2.1M11.5 23.2h9" stroke="#5F6470" strokeWidth="1.3" strokeLinecap="round" />
            <path d="m22.6 8 1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1 1-2.2Z" fill="#FFE08A" stroke="#C98A24" strokeWidth="0.75" strokeLinejoin="round" />
            <path d="M9.2 24.3h13.6" stroke="#8CB6D6" strokeWidth="1.25" strokeLinecap="round" />
        </IconFrame>
    )
}
