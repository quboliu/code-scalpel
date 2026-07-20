import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Routine } from '@/lib/api'
import RoutinesPage from '@/app/(dashboard)/tasks/routines/page'

const mocks = vi.hoisted(() => ({
    useRoutines: vi.fn(),
    forkMutate: vi.fn(),
    triggerMutate: vi.fn(),
    stateMutate: vi.fn(),
    removeMutate: vi.fn(),
    refetch: vi.fn(),
}))

vi.mock('@/app/(dashboard)/tasks/routines/_components/use-routines', () => ({
    useRoutines: mocks.useRoutines,
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: (selector: (state: { user: { id: string } }) => unknown) => selector({
        user: { id: 'current-user' },
    }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, values?: Record<string, unknown>) => {
            const labels: Record<string, string> = {
                'common.cancel': 'Cancel',
                'layout.tasksRoutines': 'Routines',
                'observability.refresh': 'Refresh',
                'tasks.routines.action.delete': 'Delete',
                'tasks.routines.action.enable': 'Enable',
                'tasks.routines.action.fork': 'Fork',
                'tasks.routines.action.pause': 'Pause',
                'tasks.routines.action.trigger': 'Trigger now',
                'tasks.routines.deleteDialogTitle': 'Delete routine?',
                'tasks.routines.new': 'New Routine',
                'tasks.routines.subtitle': 'Manage routines',
            }
            if (key === 'tasks.routines.deleteConfirm') {
                return `Delete routine "${String(values?.name)}"? This cannot be undone.`
            }
            return labels[key] ?? key
        },
    }),
}))

vi.mock('@/components/hf/PageHeader', () => ({
    PageHeader: ({ title, action }: { title: string; action?: ReactNode }) => (
        <header><h1>{title}</h1>{action}</header>
    ),
}))

vi.mock('@/components/viz/StatTile', () => ({
    StatTile: ({ label, value }: { label: string; value: string }) => <div>{label}: {value}</div>,
}))

vi.mock('@/components/hf/CardSkeleton', () => ({ CardSkeleton: () => <div>Loading</div> }))
vi.mock('@/components/hf/FilterRail', () => ({ FilterRail: () => null }))
vi.mock('@/components/hf/EmptyState', () => ({ EmptyState: ({ title }: { title: string }) => <div>{title}</div> }))
vi.mock('@/app/(dashboard)/tasks/routines/_components/create-routine-form', () => ({ CreateForm: () => null }))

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
        <div role="dialog" aria-label={title} data-pending={pending ? 'true' : 'false'}>
            <p>{description}</p>
            <button type="button" disabled={pending} onClick={onCancel}>{cancelLabel}</button>
            <button type="button" disabled={pending} onClick={onConfirm}>{confirmLabel}</button>
        </div>
    ) : null,
}))

const routine = (id: string, name: string): Routine => ({
    id,
    owner_id: 'another-user',
    name,
    description: `${name} description`,
    origin: 'user',
    visibility: 'public',
    kind: 'agentic',
    prompt: `Run ${name}`,
    side_effect_level: 'A',
    schedule_kind: 'interval',
    schedule_expr: '1h',
    timezone: 'UTC',
    repeat_done: 0,
    state: 'enabled',
    consecutive_failures: 0,
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T00:00:00Z',
})

const routineA = routine('routine-a', 'Routine Alpha')
const routineB = routine('routine-b', 'Routine Beta')

function createRoutinesState() {
    return {
        showCreate: false,
        setShowCreate: vi.fn(),
        filtersOpen: false,
        setFiltersOpen: vi.fn(),
        filters: { query: '', kind: 'all', origin: 'all', state: 'all' },
        setFilters: vi.fn(),
        routines: [routineA, routineB],
        filtered: [routineA, routineB],
        active: 2,
        failing: 0,
        isLoading: false,
        isFetching: false,
        error: null,
        refetch: mocks.refetch,
        runCellsByRoutine: new Map(),
        invalidate: vi.fn(),
        setState: {
            mutate: mocks.stateMutate,
            isPending: true,
            variables: { id: routineA.id, state: 'paused' },
        },
        trigger: {
            mutate: mocks.triggerMutate,
            isPending: true,
            variables: routineB.id,
        },
        remove: {
            mutate: mocks.removeMutate,
            isPending: true,
            variables: routineB.id,
        },
        fork: {
            mutate: mocks.forkMutate,
            isPending: true,
            variables: routineA,
        },
        activeFilterCount: 0,
        hasFilters: false,
        clearFacets: vi.fn(),
        clearAll: vi.fn(),
        filterSections: [],
    }
}

function rowFor(name: string) {
    const article = screen.getByRole('link', { name }).closest('article')
    if (!article) throw new Error(`Missing routine row: ${name}`)
    return within(article)
}

describe('/tasks/routines action feedback', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
    })

    it('disables only the row owning each mutation variable', () => {
        mocks.useRoutines.mockReturnValue(createRoutinesState())
        render(<RoutinesPage />)

        const alpha = rowFor('Routine Alpha')
        const beta = rowFor('Routine Beta')

        expect((alpha.getByRole('button', { name: 'Fork' }) as HTMLButtonElement).disabled).toBe(true)
        expect((beta.getByRole('button', { name: 'Fork' }) as HTMLButtonElement).disabled).toBe(false)
        expect((alpha.getByRole('button', { name: 'Trigger now' }) as HTMLButtonElement).disabled).toBe(false)
        expect((beta.getByRole('button', { name: 'Trigger now' }) as HTMLButtonElement).disabled).toBe(true)
        expect((alpha.getByRole('button', { name: 'Pause' }) as HTMLButtonElement).disabled).toBe(true)
        expect((beta.getByRole('button', { name: 'Pause' }) as HTMLButtonElement).disabled).toBe(false)
        expect((alpha.getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(false)
        expect((beta.getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('uses the shared confirmation, cancels without a request, and closes only after delete success', () => {
        const state = createRoutinesState()
        mocks.useRoutines.mockImplementation(() => state)
        const nativeConfirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
        const view = render(<RoutinesPage />)

        fireEvent.click(rowFor('Routine Alpha').getByRole('button', { name: 'Delete' }))

        expect(nativeConfirm).not.toHaveBeenCalled()
        let dialog = screen.getByRole('dialog', { name: 'Delete routine?' })
        expect(dialog.textContent)
            .toContain('Delete routine "Routine Alpha"? This cannot be undone.')
        expect((within(dialog).getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(false)

        state.remove.variables = routineA.id
        view.rerender(<RoutinesPage />)
        dialog = screen.getByRole('dialog', { name: 'Delete routine?' })
        expect((within(dialog).getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(true)

        state.remove.variables = routineB.id
        view.rerender(<RoutinesPage />)
        dialog = screen.getByRole('dialog', { name: 'Delete routine?' })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
        expect(mocks.removeMutate).not.toHaveBeenCalled()
        expect(screen.queryByRole('dialog')).toBeNull()

        fireEvent.click(rowFor('Routine Alpha').getByRole('button', { name: 'Delete' }))
        dialog = screen.getByRole('dialog', { name: 'Delete routine?' })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

        expect(mocks.removeMutate).toHaveBeenCalledTimes(1)
        expect(mocks.removeMutate.mock.calls[0][0]).toBe(routineA.id)
        expect(screen.getByRole('dialog', { name: 'Delete routine?' })).not.toBeNull()

        const options = mocks.removeMutate.mock.calls[0][1] as { onSuccess: () => void }
        act(() => options.onSuccess())
        expect(screen.queryByRole('dialog')).toBeNull()
    })
})
