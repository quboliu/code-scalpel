export function Logo({ className = 'h-7 w-7' }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-hidden="true"
        >
            <defs>
                <linearGradient id="cs-logo-bg" x1="5" y1="3" x2="27" y2="29" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FEF3C7" />
                    <stop offset="0.52" stopColor="#ECFDF5" />
                    <stop offset="1" stopColor="#E0F2FE" />
                </linearGradient>
                <linearGradient id="cs-logo-slice" x1="10" y1="25" x2="23" y2="7" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#0EA5E9" />
                    <stop offset="0.55" stopColor="#14B8A6" />
                    <stop offset="1" stopColor="#F59E0B" />
                </linearGradient>
            </defs>
            <rect x="2.5" y="2.5" width="27" height="27" rx="8.5" fill="url(#cs-logo-bg)" />
            <rect x="2.5" y="2.5" width="27" height="27" rx="8.5" stroke="#E5E7EB" />
            <path d="M10.4 24.7L18.2 8.6L23.7 5.7L21.1 11.5L13.5 25.1L10.4 24.7Z" fill="url(#cs-logo-slice)" />
            <path d="M13.6 24.8L21.1 11.5L23.7 5.7L22.9 12.1L16.3 24.6L13.6 24.8Z" fill="#F8FAFC" opacity="0.7" />
            <path d="M9.4 25.7L13.5 25.1L16.3 24.6L13.4 27.1L9.4 25.7Z" fill="#475569" />
            <path d="M8.3 12.1L5.6 16L8.3 19.9" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M23.7 12.1L26.4 16L23.7 19.9" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10.6 21.3L15.8 18.7L22 21.4" stroke="#14B8A6" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
            <circle cx="18.9" cy="8" r="2.2" fill="#F59E0B" stroke="white" strokeWidth="1" />
            <circle cx="10.6" cy="21.3" r="2" fill="#0EA5E9" stroke="white" strokeWidth="1" />
            <circle cx="22" cy="21.4" r="2" fill="#14B8A6" stroke="white" strokeWidth="1" />
        </svg>
    )
}
