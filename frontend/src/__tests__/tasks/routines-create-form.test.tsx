import type { PropsWithChildren } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CreateForm } from '@/app/(dashboard)/tasks/routines/_components/create-routine-form'

const mocks = vi.hoisted(() => ({
    handlers: vi.fn(),
    create: vi.fn(),
    onDone: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: {
        routines: {
            handlers: mocks.handlers,
            create: mocks.create,
        },
    },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => key,
    }),
}))

function renderCreateForm() {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    })
    const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    return render(<CreateForm onDone={mocks.onDone} />, { wrapper })
}

describe('routines CreateForm error announcement', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.handlers.mockResolvedValue({ handlers: [] })
        mocks.create.mockResolvedValue({})
    })

    afterEach(() => cleanup())

    it('announces client-side validation errors with role="alert"', () => {
        renderCreateForm()

        fireEvent.click(screen.getByRole('button', { name: 'tasks.routines.form.submit' }))

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toBe('tasks.routines.error.nameRequired')
        expect(mocks.create).not.toHaveBeenCalled()
    })

    it('announces server errors with role="alert" and keeps the filled content', async () => {
        mocks.create.mockRejectedValue(new Error('Server rejected the routine'))
        renderCreateForm()

        fireEvent.change(screen.getByPlaceholderText('tasks.routines.form.namePlaceholder'), {
            target: { value: 'My routine' },
        })
        fireEvent.change(screen.getByPlaceholderText('tasks.routines.form.promptPlaceholder'), {
            target: { value: 'Label my docs' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'tasks.routines.form.submit' }))

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toBe('Server rejected the routine')
        expect((screen.getByPlaceholderText('tasks.routines.form.namePlaceholder') as HTMLInputElement).value).toBe('My routine')
        expect((screen.getByPlaceholderText('tasks.routines.form.promptPlaceholder') as HTMLTextAreaElement).value).toBe('Label my docs')
        expect(mocks.onDone).not.toHaveBeenCalled()
    })
})
