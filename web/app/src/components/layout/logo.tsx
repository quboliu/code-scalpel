export function Logo({ className = 'h-7 w-7' }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
        >
            {/* Scalpel blade */}
            <path
                d="M8 26L20 6h4L12 26H8z"
                fill="currentColor"
                opacity="0.9"
            />
            {/* Code bracket left */}
            <path
                d="M6 10L2 16l4 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.6"
            />
            {/* Code bracket right */}
            <path
                d="M26 10l4 6-4 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.6"
            />
            {/* Graph node dots */}
            <circle cx="16" cy="8" r="2" fill="currentColor" opacity="0.4" />
            <circle cx="10" cy="20" r="1.5" fill="currentColor" opacity="0.4" />
            <circle cx="22" cy="20" r="1.5" fill="currentColor" opacity="0.4" />
        </svg>
    )
}
