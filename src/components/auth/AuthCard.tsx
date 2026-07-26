'use client'

import { useId, type ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export interface AuthCardProps {
    /** 卡片标题（必填）：渲染为 card heading，文案完全由消费者按 locale 提供，组件不设默认。 */
    title: ReactNode
    /** 副标题（可选）：存在时通过 heading 的 aria-describedby 精确关联，省略时不留无效关联。 */
    subtitle?: ReactNode
    /** 认证错误（可选）：非空时以 role="alert" 呈现在标题与正文之间，组件不吞错、不做校验。 */
    error?: ReactNode
    /** 页脚槽位（可选）：容纳注册/登录互跳等导航节点。 */
    footer?: ReactNode
    /** 正文槽位：通常为消费者自带的表单。 */
    children: ReactNode
    className?: string
}

// 认证卡 canonical 布局件（T8-A）：只做结构与可访问性（heading/alert/槽位），
// 不持有客户端状态、路由、API、toast、表单校验或文案；视觉全部复用 ui/card 与 semantic token。
export function AuthCard({ title, subtitle, error, footer, children, className }: AuthCardProps) {
    // useId 保证同页多张 AuthCard 的 heading/subtitle DOM id 不冲突。
    const titleId = useId()
    const subtitleId = useId()
    const hasError = error !== undefined && error !== null && error !== ''

    return (
        <Card className={cn('w-full min-w-0 max-w-md', className)}>
            <CardHeader className="min-w-0">
                <CardTitle id={titleId} aria-describedby={subtitle ? subtitleId : undefined}>
                    {title}
                </CardTitle>
                {subtitle ? <CardDescription id={subtitleId}>{subtitle}</CardDescription> : null}
            </CardHeader>
            {hasError ? (
                <div
                    role="alert"
                    className="mx-5 mb-5 min-w-0 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                    {error}
                </div>
            ) : null}
            <CardContent className="min-w-0">{children}</CardContent>
            {footer ? <CardFooter className="min-w-0 flex-wrap">{footer}</CardFooter> : null}
        </Card>
    )
}
