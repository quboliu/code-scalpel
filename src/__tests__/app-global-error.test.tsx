import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GlobalError, { globalErrorActions } from '../app/global-error'

const ownLanguageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'language')
const ownClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
const ownExecCommandDescriptor = Object.getOwnPropertyDescriptor(document, 'execCommand')

function restoreOwnProperty(target: object, key: string, descriptor: PropertyDescriptor | undefined) {
    if (descriptor) {
        Object.defineProperty(target, key, descriptor)
        return
    }
    Reflect.deleteProperty(target, key)
}

function setLanguage(language: string) {
    Object.defineProperty(navigator, 'language', { configurable: true, value: language })
}

function makeError(digest?: string): Error & { digest?: string } {
    const error = new Error('boom') as Error & { digest?: string }
    if (digest) error.digest = digest
    return error
}

const noop = () => undefined

describe('app/global-error', () => {
    let consoleErrorSpy: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(noop)
    })

    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
        restoreOwnProperty(navigator, 'language', ownLanguageDescriptor)
        restoreOwnProperty(navigator, 'clipboard', ownClipboardDescriptor)
        restoreOwnProperty(document, 'execCommand', ownExecCommandDescriptor)
    })

    const globalErrorLogs = () => consoleErrorSpy.mock.calls.filter((call: unknown[]) => call[0] === '[global-error]')

    it('renders a self-contained alert boundary', () => {
        render(<GlobalError error={makeError()} reset={noop} />)

        expect(screen.getByTestId('global-route-error').getAttribute('role')).toBe('alert')
    })

    it('focuses retry initially and calls reset', () => {
        const reset = vi.fn()
        render(<GlobalError error={makeError()} reset={reset} />)

        const retry = screen.getByTestId('global-route-error-retry')
        expect(document.activeElement).toBe(retry)
        expect(retry.style.minHeight).toBe('44px')
        fireEvent.click(retry)
        expect(reset).toHaveBeenCalledTimes(1)
    })

    it('delegates reload through the real-action seam', () => {
        const reload = vi.spyOn(globalErrorActions, 'reload').mockImplementation(noop)
        render(<GlobalError error={makeError()} reset={noop} />)

        const reloadButton = screen.getByTestId('global-route-error-reload')
        expect(reloadButton.style.minHeight).toBe('44px')
        fireEvent.click(reloadButton)
        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('shows digest context and copy only when a digest exists', () => {
        const { rerender } = render(<GlobalError error={makeError('digest-123')} reset={noop} />)

        expect(screen.getByText('digest-123')).toBeTruthy()
        expect(screen.queryByTestId('global-route-error-copy')).not.toBeNull()

        rerender(<GlobalError error={makeError()} reset={noop} />)
        expect(screen.queryByTestId('global-route-error-copy')).toBeNull()
    })

    it('copies the digest with navigator.clipboard', async () => {
        setLanguage('en-US')
        const writeText = vi.fn().mockResolvedValue(undefined)
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        })
        render(<GlobalError error={makeError('digest-clipboard')} reset={noop} />)

        fireEvent.click(screen.getByTestId('global-route-error-copy'))

        await waitFor(() => expect(writeText).toHaveBeenCalledWith('digest-clipboard'))
        expect(await screen.findByText('Copied')).toBeTruthy()
    })

    it('falls back to execCommand and removes its textarea when clipboard rejects', async () => {
        setLanguage('en-US')
        const writeText = vi.fn().mockRejectedValue(new Error('denied'))
        const execCommand = vi.fn().mockReturnValue(true)
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        })
        Object.defineProperty(document, 'execCommand', {
            configurable: true,
            value: execCommand,
        })
        render(<GlobalError error={makeError('digest-fallback')} reset={noop} />)

        fireEvent.click(screen.getByTestId('global-route-error-copy'))

        await waitFor(() => expect(execCommand).toHaveBeenCalledWith('copy'))
        expect(document.querySelector('textarea')).toBeNull()
        expect(await screen.findByText('Copied')).toBeTruthy()
    })

    it('selects Chinese labels only for a zh navigator language', () => {
        setLanguage('zh-CN')
        render(<GlobalError error={makeError('digest-zh')} reset={noop} />)

        expect(screen.getByText('应用渲染失败')).toBeTruthy()
        expect(screen.getByText('重试')).toBeTruthy()
        expect(screen.getByText('刷新页面')).toBeTruthy()
        expect(screen.getByText('错误摘要')).toBeTruthy()
        expect(screen.getByText('复制摘要')).toBeTruthy()
    })

    it('uses English labels for non-zh navigator languages', () => {
        setLanguage('en-US')
        render(<GlobalError error={makeError('digest-en')} reset={noop} />)

        expect(screen.getByText('Application render failed')).toBeTruthy()
        expect(screen.getByText('Try again')).toBeTruthy()
        expect(screen.getByText('Reload page')).toBeTruthy()
        expect(screen.getByText('Error digest')).toBeTruthy()
        expect(screen.getByText('Copy digest')).toBeTruthy()
    })

    it('logs the same error only once across rerenders', () => {
        const error = makeError()
        const { rerender } = render(<GlobalError error={error} reset={noop} />)

        rerender(<GlobalError error={error} reset={noop} />)

        expect(globalErrorLogs()).toHaveLength(1)
        expect(globalErrorLogs()[0]?.[1]).toBe(error)
    })

    it('never touches Web Storage', () => {
        const storageSpies = [
            vi.spyOn(Storage.prototype, 'getItem'),
            vi.spyOn(Storage.prototype, 'setItem'),
            vi.spyOn(Storage.prototype, 'removeItem'),
            vi.spyOn(Storage.prototype, 'clear'),
            vi.spyOn(Storage.prototype, 'key'),
        ]
        vi.spyOn(globalErrorActions, 'reload').mockImplementation(noop)
        render(<GlobalError error={makeError()} reset={noop} />)

        fireEvent.click(screen.getByTestId('global-route-error-retry'))
        fireEvent.click(screen.getByTestId('global-route-error-reload'))

        for (const storageSpy of storageSpies) {
            expect(storageSpy).not.toHaveBeenCalled()
        }
    })
})
