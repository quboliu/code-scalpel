import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TaskRow } from '@/components/tasks/task-row'
import type { UnifiedTask } from '@/lib/tasks/types'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key}:${Object.values(vars).join(',')}` : key,
    }),
}))

function makeTask(overrides: Partial<UnifiedTask> = {}): UnifiedTask {
    return {
        kind: 'agent',
        id: 'session-1',
        status: 'running',
        rawStatus: 'running',
        projectName: 'alpha',
        meta: [],
        canStop: true,
        ...overrides,
    }
}

describe('TaskRow stop flow (P38 #3)', () => {
    beforeEach(() => vi.clearAllMocks())
    afterEach(() => cleanup())

    it('requires the inline two-stage confirmation before dispatching', () => {
        const onStop = vi.fn().mockResolvedValue(true)
        render(<TaskRow task={makeTask()} onStop={onStop} />)

        fireEvent.click(screen.getByRole('button', { name: 'tasks.action.stopTask:alpha' }))
        expect(onStop).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { name: 'tasks.action.stopConfirm' }))
        expect(onStop).toHaveBeenCalledTimes(1)
        expect(onStop).toHaveBeenCalledWith(expect.objectContaining({ kind: 'agent', id: 'session-1' }))
        // 派发后确认态关闭，回到一段按钮
        expect(screen.getByRole('button', { name: 'tasks.action.stopTask:alpha' })).toBeTruthy()
    })

    it('cancel closes the confirmation without dispatching', () => {
        const onStop = vi.fn().mockResolvedValue(true)
        render(<TaskRow task={makeTask()} onStop={onStop} />)

        fireEvent.click(screen.getByRole('button', { name: 'tasks.action.stopTask:alpha' }))
        fireEvent.click(screen.getByRole('button', { name: 'tasks.action.stopCancel' }))

        expect(onStop).not.toHaveBeenCalled()
        expect(screen.queryByRole('button', { name: 'tasks.action.stopConfirm' })).toBeNull()
    })

    it('disables the stop button and reports busy while the mutation is pending', () => {
        const onStop = vi.fn().mockResolvedValue(true)
        render(<TaskRow task={makeTask()} onStop={onStop} stopping />)

        const button = screen.getByRole('button', { name: 'tasks.action.stopTask:alpha' })
        expect(button).toHaveProperty('disabled', true)
        expect(button.getAttribute('aria-busy')).toBe('true')
        expect(button.textContent).toContain('tasks.action.stopping')
    })

    it('shows an inline alert with retry on failure and redispatches on retry', () => {
        const onStop = vi.fn().mockResolvedValue(false)
        render(<TaskRow task={makeTask()} onStop={onStop} stopError={new Error('boom')} />)

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('tasks.action.stopFailed')

        fireEvent.click(screen.getByRole('button', { name: 'tasks.action.stopRetry' }))
        expect(onStop).toHaveBeenCalledTimes(1)
    })

    it('does not render a stop control when the task cannot stop', () => {
        const onStop = vi.fn()
        render(<TaskRow task={makeTask({ kind: 'analysis', canStop: false })} onStop={onStop} />)

        expect(screen.queryByRole('button', { name: /tasks\.action\.stop/ })).toBeNull()
    })
})
