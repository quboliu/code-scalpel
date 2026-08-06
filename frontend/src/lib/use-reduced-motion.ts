'use client'

import { useSyncExternalStore } from 'react'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

// 无 window（SSR）或环境没有 window.matchMedia（jsdom、旧 WebView）时：
// 订阅为 no-op、快照恒为 false（语义等同"无偏好"）。不抛错、不向全局补桩。
function hasMatchMedia(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
}

function subscribe(onStoreChange: () => void): () => void {
    if (!hasMatchMedia()) return () => {}
    const mediaQueryList = window.matchMedia(REDUCED_MOTION_QUERY)
    if (typeof mediaQueryList.addEventListener === 'function') {
        mediaQueryList.addEventListener('change', onStoreChange)
        return () => mediaQueryList.removeEventListener('change', onStoreChange)
    }
    // 兼容旧式 MediaQueryList API（如 Safari < 14）。
    mediaQueryList.addListener(onStoreChange)
    return () => mediaQueryList.removeListener(onStoreChange)
}

function getSnapshot(): boolean {
    if (!hasMatchMedia()) return false
    return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function getServerSnapshot(): boolean {
    return false
}

// SSR-safe 的 prefers-reduced-motion 订阅：服务端回退 false；客户端首次渲染即取当前
// media query 结果，变更时同步更新；listener 随卸载清理，不在渲染期写 state。
// 环境缺失 window.matchMedia 时稳定返回 false（订阅 no-op），不抛错、不补全局桩。
export function useReducedMotion(): boolean {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
