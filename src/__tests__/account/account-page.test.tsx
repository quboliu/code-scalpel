import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AccountPage from '@/app/(dashboard)/account/page'

const mocks = vi.hoisted(() => ({
    sessions: vi.fn(),
    logoutAll: vi.fn(),
    setAvatarStyle: vi.fn(),
    toastSuccess: vi.fn(),
    user: null as { id: string; email: string; display_name: string } | null,
}))

const signedInUser = { id: 'user-1', email: 'dev@example.com', display_name: 'Dev' }

vi.mock('@/lib/api', () => ({
    api: { auth: { sessions: mocks.sessions } },
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: (selector: (state: {
        user: typeof mocks.user
        logoutAll: typeof mocks.logoutAll
    }) => unknown) => selector({
        user: mocks.user,
        logoutAll: mocks.logoutAll,
    }),
}))

vi.mock('sonner', () => ({
    toast: { success: mocks.toastSuccess },
}))

vi.mock('@/components/Avatar', () => ({
    Avatar: ({ style, size }: { style: string; size: number }) => (
        <div data-testid={size === 64 ? 'avatar-preview' : 'avatar'} data-style={style} />
    ),
}))

vi.mock('@/lib/avatar', () => ({
    AVATAR_STYLES: [
        { id: 'letter', labelKey: 'account.styles.letter' },
        { id: 'bottts', labelKey: 'account.styles.bottts' },
    ],
    DEFAULT_AVATAR_STYLE: 'letter',
    getAvatarStyle: () => 'letter',
    setAvatarStyle: mocks.setAvatarStyle,
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'account.title': 'Account',
            'account.subtitle': 'Manage your profile and sessions.',
            'account.loading': 'Loading your account…',
            'account.sessionsTitle': 'Active sessions',
            'account.sessionsSubtitle': 'Devices currently signed in.',
            'account.sessionsRefresh': 'Refresh',
            'account.noSessions': 'No active sessions.',
            'account.avatarStyle': 'Avatar style',
            'account.avatarHint': 'Pick a style',
            'account.attribution': 'Avatars by',
            'account.styles.letter': 'Letter',
            'account.styles.bottts': 'Bottts',
            'account.logoutAll': 'Log out all',
            'account.logoutAllConfirmTitle': 'Log out on every device?',
            'account.logoutAllConfirmDescription': 'This revokes every active session, including this device.',
            'account.logoutAllConfirmAction': 'Log out everywhere',
            'common.cancel': 'Cancel',
        })[key as keyof Record<string, string>] ?? key,
    }),
}))

vi.mock('@/components/hf/ConfirmDialog', () => ({
    ConfirmDialog: ({
        open,
        title,
        description,
        confirmLabel,
        cancelLabel,
        pending,
        onConfirm,
        onCancel,
    }: {
        open: boolean
        title: string
        description?: string
        confirmLabel: string
        cancelLabel?: string
        pending?: boolean
        onConfirm: () => void
        onCancel: () => void
    }) => open ? (
        <div role="dialog" aria-label={title}>
            <p>{description}</p>
            <button type="button" disabled={pending} onClick={onCancel}>{cancelLabel}</button>
            <button type="button" disabled={pending} onClick={onConfirm}>{confirmLabel}</button>
        </div>
    ) : null,
}))

describe('AccountPage dangerous session action', () => {
    beforeEach(() => {
        mocks.user = { ...signedInUser }
        mocks.sessions.mockReset().mockResolvedValue({ sessions: [] })
        mocks.logoutAll.mockReset().mockResolvedValue(undefined)
        mocks.setAvatarStyle.mockReset()
        mocks.toastSuccess.mockReset()
    })

    afterEach(() => cleanup())

    it('opens and cancels the confirmation without logging out', async () => {
        render(<AccountPage />)
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(1))

        fireEvent.click(screen.getByRole('button', { name: 'Log out all' }))

        expect(mocks.logoutAll).toHaveBeenCalledTimes(0)
        expect(screen.getByRole('dialog', { name: 'Log out on every device?' })).not.toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
        expect(mocks.logoutAll).toHaveBeenCalledTimes(0)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('calls logout once on confirmation and blocks repeats while pending', async () => {
        let resolveLogout: (() => void) | undefined
        mocks.logoutAll.mockImplementation(() => new Promise<void>((resolve) => {
            resolveLogout = resolve
        }))
        render(<AccountPage />)
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(1))

        fireEvent.click(screen.getByRole('button', { name: 'Log out all' }))
        fireEvent.click(screen.getByRole('button', { name: 'Log out everywhere' }))
        await waitFor(() => expect(mocks.logoutAll).toHaveBeenCalledTimes(1))

        const confirm = screen.getByRole('button', { name: 'Log out everywhere' }) as HTMLButtonElement
        expect(confirm.disabled).toBe(true)
        fireEvent.click(confirm)
        expect(mocks.logoutAll).toHaveBeenCalledTimes(1)

        await act(async () => resolveLogout?.())
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('keeps session refresh wired to the sessions API', async () => {
        render(<AccountPage />)
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(1))

        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(2))
    })
})

describe('AccountPage visual contracts', () => {
    beforeEach(() => {
        mocks.user = { ...signedInUser }
        mocks.sessions.mockReset().mockResolvedValue({ sessions: [] })
        mocks.logoutAll.mockReset().mockResolvedValue(undefined)
        mocks.setAvatarStyle.mockReset()
        mocks.toastSuccess.mockReset()
    })

    afterEach(() => cleanup())

    it('renders an accessible structured skeleton while the user is not ready', () => {
        mocks.user = null
        const { container } = render(<AccountPage />)

        const status = screen.getByRole('status')
        expect(status.getAttribute('aria-busy')).toBe('true')
        expect(status.getAttribute('aria-label')).toBe('Loading your account…')

        // 三段骨架卡片与真实页面的 Card 结构一致，而非旧的单行 loading。
        expect(container.querySelectorAll('section > div.bg-card').length).toBe(0)
        expect(status.querySelectorAll('.bg-card').length).toBe(3)
        expect(status.querySelectorAll('.animate-pulse.bg-muted').length).toBeGreaterThan(0)
        expect(screen.queryByText('dev@example.com')).toBeNull()
        expect(mocks.sessions).not.toHaveBeenCalled()
    })

    it('unifies the three sections on the shared Card surface and lg avatar grid', async () => {
        const { container } = render(<AccountPage />)
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(1))

        const cards = container.querySelectorAll('section > div.bg-card')
        expect(cards.length).toBe(3)
        cards.forEach((card) => {
            expect(card.className).toContain('rounded-xl')
            expect(card.className).toContain('border-border/60')
            expect(card.className).toContain('shadow-hf')
        })

        const grid = container.querySelector('[class*="lg:grid-cols-7"]')
        expect(grid).not.toBeNull()
        expect(grid?.className).toContain('sm:grid-cols-4')
        expect(grid?.className).toContain('grid-cols-3')
        expect(container.querySelector('[class*="md:grid-cols-7"]')).toBeNull()
    })

    it('persists a picked style, updates the preview, and fires one toast', async () => {
        render(<AccountPage />)
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(1))

        expect(screen.getByTestId('avatar-preview').getAttribute('data-style')).toBe('letter')

        fireEvent.click(screen.getByRole('button', { name: 'Bottts' }))

        expect(mocks.setAvatarStyle).toHaveBeenCalledTimes(1)
        expect(mocks.setAvatarStyle).toHaveBeenCalledWith('dev@example.com', 'bottts')
        expect(screen.getByTestId('avatar-preview').getAttribute('data-style')).toBe('bottts')
        expect(mocks.toastSuccess).toHaveBeenCalledTimes(1)
        expect(mocks.toastSuccess).toHaveBeenCalledWith('Pick a style')
    })

    it('keeps the selected avatar option on semantic tokens with aria-pressed', async () => {
        render(<AccountPage />)
        await waitFor(() => expect(mocks.sessions).toHaveBeenCalledTimes(1))

        const selected = screen.getByRole('button', { name: 'Letter' })
        expect(selected.getAttribute('aria-pressed')).toBe('true')
        expect(selected.className).toContain('border-primary')
        expect(selected.className).toContain('ring-ring')
        expect(selected.className).not.toMatch(/blue/)

        fireEvent.click(screen.getByRole('button', { name: 'Bottts' }))

        const next = screen.getByRole('button', { name: 'Bottts' })
        expect(next.getAttribute('aria-pressed')).toBe('true')
        expect(next.className).toContain('border-primary')
        expect(next.className).not.toMatch(/blue/)
        expect(screen.getByRole('button', { name: 'Letter' }).getAttribute('aria-pressed')).toBe('false')
    })

    it('renders session loading skeletons with matching radius and semantic surface', async () => {
        let resolveSessions: ((value: { sessions: never[] }) => void) | undefined
        mocks.sessions.mockImplementation(() => new Promise<{ sessions: never[] }>((resolve) => {
            resolveSessions = resolve
        }))
        const { container } = render(<AccountPage />)

        await waitFor(() => {
            expect(container.querySelectorAll('.animate-pulse.bg-muted').length).toBeGreaterThan(0)
        })
        // 图标占位块与真实会话图标的 rounded-lg 一致。
        expect(container.querySelector('.animate-pulse.bg-muted.rounded-lg')).not.toBeNull()
        expect(screen.queryByText('No active sessions.')).toBeNull()

        await act(async () => resolveSessions?.({ sessions: [] }))
        await waitFor(() => expect(screen.getByText('No active sessions.')).not.toBeNull())
        expect(container.querySelectorAll('.animate-pulse.bg-muted').length).toBe(0)
    })
})
