import { cn } from '@/lib/utils'

/** ✦ 的唯一实现：范式身份渐变字。尺寸随外层字号，禁止再手写蓝色 ✦。 */
export function ParadigmGlyph({ className }: { className?: string }) {
    return (
        <span aria-hidden className={cn('cs-paradigm-mark select-none', className)}>
            ✦
        </span>
    )
}
