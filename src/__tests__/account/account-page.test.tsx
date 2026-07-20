import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AccountPage from '@/app/(dashboard)/account/page'

const mocks = vi.hoisted(() => ({
    sessions: vi.fn(),
    logoutAll: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: { auth: { sessions: mocks.sessions } },
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: (selector: (state: {
        user: { id: string; email: string; display_name: string }
        logoutAll: typeof mocks.logoutAll
    }) => unknown) => selector({
        user: { id: 'user-1', email: 'dev@example.com', display_name: 'Dev' },
        logoutAll: mocks.logoutAll,
    }),
}))

vi.mock('@/components/Avatar', () => ({
    Avatar: () => <div data-testid="avatar" />,
}))

vi.mock('@/lib/avatar', () => ({
    AVATAR_STYLES: [{ id: 'letter', labelKey: 'account.styles.letter' }],
    DEFAULT_AVATAR_STYLE: 'letter',
    getAvatarStyle: () => 'letter',
    setAvatarStyle: vi.fn(),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'account.title': 'Account',
            'account.sessionsRefresh': 'Refresh',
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
        mocks.sessions.mockReset().mockResolvedValue({ sessions: [] })
        mocks.logoutAll.mockReset().mockResolvedValue(undefined)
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
