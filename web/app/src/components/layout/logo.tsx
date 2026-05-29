export function Logo({ className = 'h-7 w-7' }: { className?: string }) {
    return (
        /* 品牌标：刀锋字首 + 图谱脉络（白底圆角 app icon 版）。
           位图资产由设计稿导出，拿到原始透明/矢量件后同名替换 public/brand-icon.png 即可，无需改代码。 */
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
            src="/brand-icon.png"
            alt="Code Scalpel"
            className={className}
            draggable={false}
        />
    )
}
