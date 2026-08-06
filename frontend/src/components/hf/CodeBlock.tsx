import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface CodeBlockProps {
    content: string
    language?: string
    /** 最大高度：number 按 px 处理，string 原样作为 CSS 值；超出后 pre 纵向滚动。 */
    maxHeight?: number | string
    /** 必填：pre 的可访问名。 */
    ariaLabel: string
    className?: string
    /** 可选渲染槽：以 content 原文为输入返回自定义节点（如语法高亮），替换默认纯文本；不传时行为与此前完全一致。 */
    renderContent?: (content: string) => ReactNode
}

// 语义 <pre><code>：pre 作为 role="region" 命名地标，tabIndex=0 保证键盘可滚动；
// 亮页内局部暗色代码面（--code-bg/--code-fg），不引入高亮依赖；有 language 角标时 pre 加 pt-8 防角标覆盖首行。
// renderContent 仅替换 <code> 内部的文本节点，pre 的 region/tabIndex/滚动/容器契约不变。
export function CodeBlock({ content, language, maxHeight, ariaLabel, className, renderContent }: CodeBlockProps) {
    return (
        <div className={cn('relative w-full', className)}>
            <pre
                role="region"
                tabIndex={0}
                aria-label={ariaLabel}
                style={
                    maxHeight === undefined
                        ? undefined
                        : { maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }
                }
                className={cn(
                    'max-w-full overflow-auto rounded-lg bg-[var(--code-bg)] p-4 font-mono text-[13px] leading-6 text-[var(--code-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    language && 'pt-8'
                )}
            >
                <code className={language ? `language-${language}` : undefined}>{renderContent ? renderContent(content) : content}</code>
            </pre>
            {language && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2 top-2 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-wide text-white/70"
                >
                    {language}
                </span>
            )}
        </div>
    )
}
