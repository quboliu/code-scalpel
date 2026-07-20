'use client'

import { useSyncExternalStore } from 'react'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribe(onStoreChange: () => void): () => void {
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
    return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function getServerSnapshot(): boolean {
    return false
}

// SSR-safe 的 prefers-reduced-motion 订阅：服务端回退 false；客户端首次渲染即取当前
// media query 结果，变更时同步更新；listener 随卸载清理，不在渲染期写 state。
export function useReducedMotion(): boolean {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
