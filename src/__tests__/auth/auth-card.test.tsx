import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AuthCard } from '@/components/auth/AuthCard'

describe('AuthCard', () => {
    it('title/subtitle/children/footer 均按语义出现', () => {
        render(
            <AuthCard
                title="登录"
                subtitle="使用邮箱与密码登录"
                footer={<a href="/register">去注册</a>}
            >
                <button type="submit">提交</button>
            </AuthCard>
        )

        // 标题必须是 card heading
        expect(screen.getByRole('heading', { name: '登录' })).toBeTruthy()
        expect(screen.getByText('使用邮箱与密码登录')).toBeTruthy()
        expect(screen.getByRole('button', { name: '提交' })).toBeTruthy()
        expect(screen.getByRole('link', { name: '去注册' })).toBeTruthy()
    })

    it('subtitle 存在时 heading 的 aria-describedby 精确关联到副标题 id', () => {
        render(<AuthCard title="登录" subtitle="副标题文案">正文</AuthCard>)

        const heading = screen.getByRole('heading', { name: '登录' })
        const subtitle = screen.getByText('副标题文案')
        expect(subtitle.id).not.toBe('')
        expect(heading.getAttribute('aria-describedby')).toBe(subtitle.id)
    })

    it('省略 subtitle 时 heading 不出现无效的 aria-describedby', () => {
        render(<AuthCard title="登录">正文</AuthCard>)

        const heading = screen.getByRole('heading', { name: '登录' })
        expect(heading.hasAttribute('aria-describedby')).toBe(false)
    })

    it('error 非空时渲染 role=alert，且不影响 children/footer 的正常呈现', () => {
        render(
            <AuthCard
                title="登录"
                error="邮箱或密码错误"
                footer={<a href="/register">去注册</a>}
            >
                <button type="submit">提交</button>
            </AuthCard>
        )

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('邮箱或密码错误')
        // alert 不吞掉正文与页脚
        expect(screen.getByRole('button', { name: '提交' })).toBeTruthy()
        expect(screen.getByRole('link', { name: '去注册' })).toBeTruthy()
    })

    it('error 缺省或为空字符串时不渲染 role=alert', () => {
        const { rerender } = render(<AuthCard title="登录">正文</AuthCard>)
        expect(screen.queryByRole('alert')).toBeNull()

        rerender(<AuthCard title="登录" error="">正文</AuthCard>)
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('同页两个 AuthCard 同时渲染时标题 id 不冲突', () => {
        render(
            <>
                <AuthCard title="登录">A</AuthCard>
                <AuthCard title="注册">B</AuthCard>
            </>
        )

        const loginHeading = screen.getByRole('heading', { name: '登录' })
        const registerHeading = screen.getByRole('heading', { name: '注册' })
        expect(loginHeading.id).not.toBe('')
        expect(registerHeading.id).not.toBe('')
        expect(loginHeading.id).not.toBe(registerHeading.id)
    })

    it('窄屏布局契约：卡片 w-full + max-w-md（非固定像素宽），关键容器含 min-w-0', () => {
        const { container } = render(
            <AuthCard title="登录" footer={<span>页脚</span>}>正文</AuthCard>
        )

        const card = container.firstElementChild as HTMLElement
        expect(card.className).toContain('w-full')
        expect(card.className).toContain('max-w-md')
        expect(card.className).toContain('min-w-0')
        // 宽度收敛靠 max-w token，不做固定 viewport 假设
        expect(card.className).not.toMatch(/w-\[|\bw-screen\b/)

        const content = screen.getByText('正文')
        expect(content.className).toContain('min-w-0')
        const footer = screen.getByText('页脚').parentElement as HTMLElement
        expect(footer.className).toContain('min-w-0')
    })

    it('复用 Card primitive 的 token 外观，不使用裸色值类替代实现', () => {
        const { container } = render(
            <AuthCard title="登录" error="出错了">正文</AuthCard>
        )

        const card = container.firstElementChild as HTMLElement
        // border/radius/shadow 来自 ui/card（bg-card / text-card-foreground / shadow-hf）
        expect(card.className).toContain('bg-card')
        expect(card.className).toContain('text-card-foreground')
        // error 区域走 destructive semantic token
        const alert = screen.getByRole('alert')
        expect(alert.className).toContain('text-destructive')
        // 全卡无裸色值类（不写 gray-/red-/blue-/white/black 等调色板类）
        expect(container.innerHTML).not.toMatch(
            /(?:text|bg|border)-(?:red|blue|gray|slate|amber|emerald|green|white|black)\b/
        )
    })
})
