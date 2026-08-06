export function Logo({ className = 'h-7 w-7' }: { className?: string }) {
    return (
        /* 品牌标位图资产同名替换 public/brand-icon.png 即可，无需改代码。 */
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
            src="/brand-icon.png"
            alt="Code Scalpel"
            className={className}
            draggable={false}
        />
    )
}
