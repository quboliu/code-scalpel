/**
 * T8-C / P02+P03 认证页（/login、/register）页面级回归钉子。
 *
 * 覆盖 prompt-90 六项最低可观察契约：
 * 1. 两页实际消费 AuthCard（真实组件渲染出 heading/alert 结构）、保留 TopNavbar 与 Cody，
 *    品牌图为可访问的 next/image 结构（真实 intrinsic width/height + alt）；
 * 2. 登录 email autoFocus、登录错误全页只有一个 role=alert、safeRedirect 路径仍被保留
 *    （行为性：真实 safeRedirect 实现被页面以原始 redirect 参数调用；源级：调用表达式不变）；
 * 3. 注册字段级错误的 aria-invalid/aria-describedby 精确关联（含「password 非空、confirm
 *    为空提交」这一已审计缺口的根治回归：describedby 必须指向实际存在、内容对应的节点）、
 *    持久密码规则、确认匹配的 live 文案、空值不误报、错误与 live 状态互斥不重复播报；
 * 4. 注册真实提交参数的 trim（store register 被以 trim 后 displayName 调用）；
 * 5. 手机单栏 / sm 以上两栏的稳定 class 契约（grid + sm:grid-cols-2，无脆弱像素假设）；
 * 6. globals 三条稳定 class（.form-input/.btn-primary/.cs-select）保留并具备
 *    focus-visible/disabled 可访问状态的源级契约，外加认证背景 .cs-auth-bg 暗色变体。
 *
 * mock 策略（prompt-90 允许的最小必要范围）：next/navigation、i18n、auth store、
 * TopNavbar、Cody 以桩替代；AuthCard、safeRedirect、表单交互与页面本身全部真实。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
    login: vi.fn(),
    register: vi.fn(),
    // 包装真实实现前的占位；模块 mock 工厂内会替换为真实 safeRedirect 的 spy
    safeRedirect: vi.fn(),
    searchParams: new URLSearchParams(),
}))

vi.mock('next/navigation', () => ({
    useSearchParams: () => mocks.searchParams,
}))

vi.mock('@/lib/i18n', () => ({
    // key 即文案的恒等翻译，断言直接落到 i18n key 上
    useI18n: () => ({ t: (key: string) => key, locale: 'en', setLocale: () => undefined }),
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: () => ({ login: mocks.login, register: mocks.register, isLoading: false }),
}))

// safeRedirect 不整体 mock：spy 包装真实实现，行为性证明页面仍经白名单校验
vi.mock('@/lib/safeRedirect', async (importOriginal) => {
    const mod = await importOriginal<typeof import('@/lib/safeRedirect')>()
    mocks.safeRedirect.mockImplementation(mod.safeRedirect)
    return {
        ...mod,
        // fallback 缺省时不透传多余的 undefined 实参，保证调用断言精确
        safeRedirect: (raw: string | null | undefined, fallback?: string) =>
            fallback === undefined ? mocks.safeRedirect(raw) : mocks.safeRedirect(raw, fallback),
    }
})

vi.mock('@/components/layout/top-navbar', () => ({
    TopNavbar: () => <div data-testid="top-navbar" />,
}))

vi.mock('@/components/cody/Cody', () => ({
    Cody: () => <div data-testid="cody" />,
}))

import LoginPage from '@/app/login/page'
import RegisterPage from '@/app/register/page'

const loginSource = () => readFileSync(path.resolve(process.cwd(), 'src/app/login/page.tsx'), 'utf8')
const registerSource = () => readFileSync(path.resolve(process.cwd(), 'src/app/register/page.tsx'), 'utf8')
const globalsSource = () => readFileSync(path.resolve(process.cwd(), 'src/app/globals.css'), 'utf8')

function formOf(container: HTMLElement): HTMLFormElement {
    const form = container.querySelector('form')
    expect(form, '页面应渲染真实表单').not.toBeNull()
    return form as HTMLFormElement
}

/** aria-describedby 的每个 id 都必须解析到实际存在、且有文本内容的节点 */
function expectDescribedbyTargets(input: HTMLElement) {
    const describedby = input.getAttribute('aria-describedby')
    expect(describedby, 'aria-describedby 应存在').toBeTruthy()
    for (const id of describedby!.split(/\s+/)) {
        const node = document.getElementById(id)
        expect(node, `aria-describedby 引用的 #${id} 必须实际存在`).not.toBeNull()
        expect(node!.textContent?.trim().length, `#${id} 必须有对应内容`).toBeGreaterThan(0)
    }
}

beforeEach(() => {
    mocks.login.mockReset()
    mocks.register.mockReset()
    mocks.safeRedirect.mockClear()
    mocks.searchParams = new URLSearchParams()
})

afterEach(() => {
    cleanup()
})

describe('契约 1：两页消费 AuthCard / TopNavbar / Cody / next/image', () => {
    it('登录页渲染 AuthCard 结构、TopNavbar、Cody 与 next/image 品牌图', () => {
        render(<LoginPage />)
        // 真实 AuthCard：title 槽渲染为 card heading
        expect(screen.getByRole('heading', { name: 'login.title' })).toBeTruthy()
        expect(screen.getByTestId('top-navbar')).toBeTruthy()
        expect(screen.getByTestId('cody')).toBeTruthy()
        const img = screen.getByAltText('Code Scalpel')
        expect(img.tagName).toBe('IMG')
        expect(img.getAttribute('width')).toBe('64')
        expect(img.getAttribute('height')).toBe('64')
    })

    it('注册页渲染 AuthCard 结构、TopNavbar、Cody 与 next/image 品牌图', () => {
        render(<RegisterPage />)
        expect(screen.getByRole('heading', { name: 'register.title' })).toBeTruthy()
        expect(screen.getByTestId('top-navbar')).toBeTruthy()
        expect(screen.getByTestId('cody')).toBeTruthy()
        const img = screen.getByAltText('Code Scalpel')
        expect(img.tagName).toBe('IMG')
        expect(img.getAttribute('width')).toBe('64')
        expect(img.getAttribute('height')).toBe('64')
    })

    it('两页源码均消费 AuthCard 与 next/image，无裸 img', () => {
        for (const src of [loginSource(), registerSource()]) {
            expect(src).toContain("from '@/components/auth/AuthCard'")
            expect(src).toContain("from 'next/image'")
            expect(src).not.toContain('<img')
        }
    })
})

describe('契约 2：登录页 autoFocus / 单一 alert / safeRedirect', () => {
    it('账号输入框接受短用户名，挂载即聚焦', () => {
        render(<LoginPage />)
        const email = screen.getByLabelText('login.email')
        expect(email.getAttribute('type')).toBe('text')
        expect(email.getAttribute('autocomplete')).toBe('username')
        expect(document.activeElement).toBe(email)
    })

    it('登录失败时全页只出现一个 role=alert（由 AuthCard 统一提供）', async () => {
        mocks.login.mockRejectedValue(new Error('boom'))
        const { container } = render(<LoginPage />)
        fireEvent.change(screen.getByLabelText('login.email'), { target: { value: 'a@b.c' } })
        fireEvent.change(screen.getByLabelText('login.password'), { target: { value: 'abcdefgh' } })
        fireEvent.submit(formOf(container))

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('login.errorFallback')
        expect(screen.getAllByRole('alert')).toHaveLength(1)
        expect(mocks.login).toHaveBeenCalledWith('a@b.c', 'abcdefgh')
    })

    it('redirect 参数行为性地流经真实 safeRedirect 白名单校验', () => {
        mocks.searchParams = new URLSearchParams('redirect=https://evil.example/pwn')
        render(<LoginPage />)
        // 页面渲染时即以原始（不可信）redirect 值调用 safeRedirect
        expect(mocks.safeRedirect).toHaveBeenCalledWith('https://evil.example/pwn')
        // 真实实现拒外跳：返回值必须是站内相对路径
        const result = mocks.safeRedirect.mock.results.at(-1)
        expect(result?.type).toBe('return')
        expect(String(result?.value)).toMatch(/^\/(?!\/)/)
    })

    it('源码契约：safeRedirect(searchParams.get(\'redirect\')) 与 window.location.href 落点不变', () => {
        const src = loginSource()
        expect(src).toContain("safeRedirect(searchParams.get('redirect'))")
        expect(src).toContain('window.location.href = redirect')
    })
})

describe('契约 3：注册字段级 aria 关联 / 持久规则 / live 匹配状态', () => {
    function fillRegister(overrides: { displayName?: string; email?: string; password?: string; confirm?: string } = {}) {
        const values = {
            displayName: 'Operator',
            email: 'a@b.c',
            password: 'abcdefgh',
            confirm: 'abcdefgh',
            ...overrides,
        }
        fireEvent.change(screen.getByLabelText('register.displayName'), { target: { value: values.displayName } })
        fireEvent.change(screen.getByLabelText('register.email'), { target: { value: values.email } })
        fireEvent.change(screen.getByLabelText('register.password'), { target: { value: values.password } })
        fireEvent.change(screen.getByLabelText('register.confirm'), { target: { value: values.confirm } })
    }

    it('首个 displayName 输入框挂载即聚焦', () => {
        render(<RegisterPage />)
        expect(document.activeElement).toBe(screen.getByLabelText('register.displayName'))
    })

    it('提交本地校验产生字段级错误，且每个 aria-describedby 都解析到真实内容节点', () => {
        const { container } = render(<RegisterPage />)
        // 关键回归场景：password 非空、confirm 为空（hasConfirm=false 的旧缺口）
        fillRegister({ displayName: 'A', password: 'short', confirm: '' })
        fireEvent.submit(formOf(container))

        const displayName = screen.getByLabelText('register.displayName')
        expect(displayName.getAttribute('aria-invalid')).toBe('true')
        expect(displayName.getAttribute('aria-describedby')).toBe('register-displayName-error')
        expectDescribedbyTargets(displayName)
        expect(document.getElementById('register-displayName-error')!.textContent).toContain(
            'register.error.displayNameLength',
        )

        const password = screen.getByLabelText('register.password')
        expect(password.getAttribute('aria-invalid')).toBe('true')
        expect(password.getAttribute('aria-describedby')).toContain('register-password-error')
        expect(password.getAttribute('aria-describedby')).toContain('register-password-rule')
        expectDescribedbyTargets(password)

        // 根治钉子：confirm 为空时也必须存在唯一、内容对应的描述节点并被精确关联
        const confirm = screen.getByLabelText('register.confirm')
        expect(confirm.getAttribute('aria-invalid')).toBe('true')
        expect(confirm.getAttribute('aria-describedby')).toBe('register-confirm-error')
        expectDescribedbyTargets(confirm)
        expect(document.getElementById('register-confirm-error')!.textContent).toContain(
            'register.error.passwordMismatch',
        )

        // 字段级错误阻断提交，不触达 store
        expect(mocks.register).not.toHaveBeenCalled()
        // API 级错误槽不被本地校验误用：无页面级 alert
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('confirm 提交错误与 live 状态互斥：同一时刻只有一个状态节点，不重复播报', () => {
        const { container } = render(<RegisterPage />)
        fillRegister({ password: 'abcdefgh', confirm: 'abcdxxxx' })
        fireEvent.submit(formOf(container))

        expect(document.getElementById('register-confirm-error')).not.toBeNull()
        expect(document.getElementById('register-confirm-status')).toBeNull()
        expect(container.querySelectorAll('#register-confirm-error, #register-confirm-status')).toHaveLength(1)
    })

    it('编辑 confirm 或 password 后，confirm 的过期失配/invalid 状态被清除', () => {
        const { container } = render(<RegisterPage />)
        fillRegister({ password: 'abcdefgh', confirm: 'abcdxxxx' })
        fireEvent.submit(formOf(container))
        const confirm = screen.getByLabelText('register.confirm')
        expect(confirm.getAttribute('aria-invalid')).toBe('true')

        // 编辑 confirm：错误节点消失，live 状态接管
        fireEvent.change(confirm, { target: { value: 'abcdxxxy' } })
        expect(document.getElementById('register-confirm-error')).toBeNull()
        expect(confirm.getAttribute('aria-invalid')).toBeNull()
        expect(confirm.getAttribute('aria-describedby')).toBe('register-confirm-status')

        // 再次提交出错后编辑 password：confirm 的过期 invalid 同样不得残留
        fireEvent.submit(formOf(container))
        expect(confirm.getAttribute('aria-invalid')).toBe('true')
        fireEvent.change(screen.getByLabelText('register.password'), { target: { value: 'abcdefgX' } })
        expect(document.getElementById('register-confirm-error')).toBeNull()
        expect(confirm.getAttribute('aria-invalid')).toBeNull()
    })

    it('密码规则持久可见（非出错才出现），出错时与错误节点共存', () => {
        const { container } = render(<RegisterPage />)
        expect(document.getElementById('register-password-rule')!.textContent).toContain('register.passwordHint')
        fillRegister({ password: 'short', confirm: '' })
        fireEvent.submit(formOf(container))
        expect(document.getElementById('register-password-error')).not.toBeNull()
        expect(document.getElementById('register-password-rule')!.textContent).toContain('register.passwordHint')
    })

    it('确认密码 live 状态：空值不表态，非空按匹配/不匹配双编码且唯一', () => {
        render(<RegisterPage />)
        const password = screen.getByLabelText('register.password')
        const confirm = screen.getByLabelText('register.confirm')

        // 空 confirm：无状态节点、绝不误报「已匹配」、无 describedby
        expect(document.getElementById('register-confirm-status')).toBeNull()
        expect(screen.queryByText('register.error.passwordMatch')).toBeNull()
        expect(confirm.getAttribute('aria-describedby')).toBeNull()

        fireEvent.change(password, { target: { value: 'abcdefgh' } })
        fireEvent.change(confirm, { target: { value: 'abcdefgh' } })
        const matched = document.getElementById('register-confirm-status')
        expect(matched).not.toBeNull()
        expect(matched!.textContent).toContain('register.error.passwordMatch')
        expect(confirm.getAttribute('aria-describedby')).toBe('register-confirm-status')

        fireEvent.change(confirm, { target: { value: 'abcdefgX' } })
        const mismatched = document.getElementById('register-confirm-status')
        expect(mismatched).not.toBeNull()
        expect(mismatched!.textContent).toContain('register.error.passwordMismatch')
        expect(mismatched!.textContent).not.toContain('register.error.passwordMatch')

        // 清空 confirm：状态消失，不误报匹配
        fireEvent.change(confirm, { target: { value: '' } })
        expect(document.getElementById('register-confirm-status')).toBeNull()
        expect(screen.queryByText('register.error.passwordMatch')).toBeNull()
    })
})

describe('契约 4：注册真实提交参数 trim 与成功路径', () => {
    it('displayName 以 trim 后的值调用 store register', async () => {
        mocks.register.mockResolvedValue(undefined)
        const { container } = render(<RegisterPage />)
        fireEvent.change(screen.getByLabelText('register.displayName'), { target: { value: '  Operator  ' } })
        fireEvent.change(screen.getByLabelText('register.email'), { target: { value: 'a@b.c' } })
        fireEvent.change(screen.getByLabelText('register.password'), { target: { value: 'abcdefgh' } })
        fireEvent.change(screen.getByLabelText('register.confirm'), { target: { value: 'abcdefgh' } })
        fireEvent.submit(formOf(container))

        await waitFor(() => {
            expect(mocks.register).toHaveBeenCalledWith('a@b.c', 'abcdefgh', 'Operator')
        })
        // 成功跳转落点不回归（jsdom 不实现导航，以源码契约钉住）
        expect(registerSource()).toContain("window.location.href = '/codesets'")
    })
})

describe('契约 5：响应式 grid 稳定 class 契约', () => {
    it('资料区与密码区均为 grid + sm:grid-cols-2（手机自然单栏），无固定像素列', () => {
        const { container } = render(<RegisterPage />)
        const grids = Array.from(container.querySelectorAll('div.grid'))
        expect(grids.length).toBeGreaterThanOrEqual(2)
        for (const grid of grids) {
            const className = (grid as HTMLElement).className
            // 无 grid-cols-1 基类即手机单栏；sm 起两栏
            expect(className).toContain('sm:grid-cols-2')
            expect(className).not.toMatch(/\bgrid-cols-\[/)
            expect(className).not.toMatch(/\bw-\[\d+px\]/)
        }
        // 密码区以分隔线与资料区区分（第二区含 border-t）
        expect(grids.some((g) => (g as HTMLElement).className.includes('border-t'))).toBe(true)
    })

    it('两页卡片外层 w-full max-w-md + px-4，不做固定 viewport 宽度假设', () => {
        for (const page of [<LoginPage key="login" />, <RegisterPage key="register" />]) {
            const { container } = render(page)
            const outer = container.querySelector('.cs-auth-bg') as HTMLElement
            expect(outer).not.toBeNull()
            expect(outer.className).toContain('px-4')
            const cardShell = container.querySelector('.max-w-md') as HTMLElement
            expect(cardShell).not.toBeNull()
            expect(cardShell.className).toContain('w-full')
            expect(container.innerHTML).not.toMatch(/\bw-screen\b/)
            cleanup()
        }
    })
})

describe('契约 6：globals 三条稳定 class 的源级契约', () => {
    function blockOf(css: string, selector: string): string {
        const match = css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([\\s\\S]*?)\\}`))
        expect(match, `globals.css 应保留 ${selector}`).not.toBeNull()
        return match![1]
    }

    it('.form-input 保留并具备 focus-visible / disabled / aria-invalid 状态', () => {
        const block = blockOf(globalsSource(), '.form-input')
        expect(block).toContain('focus-visible:ring-2')
        expect(block).toContain('disabled:cursor-not-allowed')
        expect(block).toContain('aria-[invalid=true]:border-destructive/70')
    })

    it('.btn-primary 保留并具备 focus-visible / disabled 状态与 token 外观', () => {
        const block = blockOf(globalsSource(), '.btn-primary')
        expect(block).toContain('bg-primary')
        expect(block).toContain('focus-visible:ring-2')
        expect(block).toContain('disabled:opacity-60')
    })

    it('.cs-select 保留并具备 focus-visible / disabled 状态', () => {
        const block = blockOf(globalsSource(), '.cs-select')
        expect(block).toContain('focus-visible:ring-2')
        expect(block).toContain('disabled:cursor-not-allowed')
    })

    it('.cs-auth-bg 认证背景保留亮/暗双变体', () => {
        const css = globalsSource()
        expect(css).toContain('.cs-auth-bg')
        expect(css).toContain('.dark .cs-auth-bg')
    })
})
