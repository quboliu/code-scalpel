import { act, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useReducedMotion } from '@/lib/use-reduced-motion'

const QUERY = '(prefers-reduced-motion: reduce)'

function stubMatchMedia(initialMatches: boolean, legacy = false) {
    let matches = initialMatches
    const listeners = new Set<() => void>()
    const mql: Record<string, unknown> = {
        media: QUERY,
        onchange: null,
        dispatchEvent: () => false,
        get matches() {
            return matches
        },
    }
    if (legacy) {
        mql.addListener = (listener: () => void) => listeners.add(listener)
        mql.removeListener = (listener: () => void) => listeners.delete(listener)
    } else {
        mql.addEventListener = (_type: string, listener: () => void) => listeners.add(listener)
        mql.removeEventListener = (_type: string, listener: () => void) => listeners.delete(listener)
    }
    vi.stubGlobal('matchMedia', () => mql)
    return {
        listeners,
        setMatches(next: boolean) {
            matches = next
            listeners.forEach((listener) => listener())
        },
    }
}

function Probe() {
    const reduced = useReducedMotion()
    return <span>{reduced ? 'reduce' : 'no-preference'}</span>
}

describe('useReducedMotion', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('SSR 安全：无 matchMedia 环境下服务端渲染回退为 false', () => {
        // jsdom 本身不提供 window.matchMedia；此处不打桩，renderToString 若触碰它会直接抛错。
        expect(renderToString(<Probe />)).toContain('no-preference')
    })

    it('首次客户端渲染即反映当前 media query 结果', () => {
        stubMatchMedia(true)
        render(<Probe />)
        expect(screen.getByText('reduce')).toBeTruthy()
    })

    it('响应 media query 变更（标准 addEventListener API）', () => {
        const stub = stubMatchMedia(false)
        render(<Probe />)
        expect(screen.getByText('no-preference')).toBeTruthy()
        expect(stub.listeners.size).toBe(1)

        act(() => stub.setMatches(true))
        expect(screen.getByText('reduce')).toBeTruthy()
    })

    it('卸载时清理标准 listener', () => {
        const stub = stubMatchMedia(false)
        const { unmount } = render(<Probe />)
        expect(stub.listeners.size).toBe(1)

        unmount()
        expect(stub.listeners.size).toBe(0)
    })

    it('兼容旧式 addListener/removeListener API 并同样清理', () => {
        const stub = stubMatchMedia(false, true)
        const { unmount } = render(<Probe />)
        expect(screen.getByText('no-preference')).toBeTruthy()
        expect(stub.listeners.size).toBe(1)

        act(() => stub.setMatches(true))
        expect(screen.getByText('reduce')).toBeTruthy()

        unmount()
        expect(stub.listeners.size).toBe(0)
    })
})
