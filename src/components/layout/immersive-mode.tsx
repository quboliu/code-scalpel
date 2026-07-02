'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { TopNavbar } from './top-navbar'

// --- Context ---

interface ImmersiveContextValue {
    immersive: boolean
    toggleImmersive: () => void
    setImmersive: (v: boolean) => void
}

const ImmersiveContext = createContext<ImmersiveContextValue>({
    immersive: false,
    toggleImmersive: () => {},
    setImmersive: () => {},
})

export const useImmersive = () => useContext(ImmersiveContext)

// --- Provider ---

export function ImmersiveProvider({ children }: { children: React.ReactNode }) {
    const [immersive, setImmersive] = useState(false)

    const toggleImmersive = useCallback(() => setImmersive(v => !v), [])

    // Esc key exits immersive mode
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && immersive) setImmersive(false)
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [immersive])

    return (
        <ImmersiveContext.Provider value={{ immersive, toggleImmersive, setImmersive }}>
            {children}
        </ImmersiveContext.Provider>
    )
}

// --- Layout ---

// 需要"全宽 + 撑满视口高度"布局的页面（IDE 风格、画布类）。
// 必须按**路径段**匹配，不能用 substring：
//   - '/codesets/<id>/files'        → 段含 'files'
//   - '/codesets/<id>/graph'(/...)  → 段含 'graph'
// 旧实现写的是顶层路由 '/files'，根本匹配不到嵌套的 '/codesets/<id>/files'，
// 导致 <main> 不是 flex 容器、子布局 flex-1 失效、编辑器高度塌缩。
function isFullWidthPath(pathname: string): boolean {
    const segments = pathname.split('/').filter(Boolean)
    const isCodesetProfile = segments[0] === 'codesets' && segments.length === 2 && segments[1] !== 'new'
    // space 路由（/codesets/<id>/space）也走全宽 flex 布局，否则默认 main
    // 的 overflow-auto 会把左右两栏的滚动 hijack 成 page 级整体滚动，
    // 用户感知就是"侧边栏和编辑器滑动绑死"。详见
    // tasks/202605231236-space-scroll-isolation/。
    // Profile 路由（/codesets/<id>）同样是三栏阅读器，需要固定高度的父链；
    // 否则 OUTLINE / 正文 / Source files 会被默认 main 的 page 级滚动带动。
    //   - '/studio'                     → 段含 'studio'（v2 Studio 全屏创作台）
    //   - 旧 workbench 段只保留内部兼容；对外请求会重定向到 /studio。
    return (
        isCodesetProfile ||
        segments.includes('studio') ||
        segments.includes('files') ||
        segments.includes('graph') ||
        segments.includes('space') ||
        segments.includes('draw') ||
        segments.includes('doc')
    )
}

export function ImmersiveLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname()
    const { immersive } = useImmersive()

    const isFullWidth = isFullWidthPath(pathname)

    if (immersive) {
        // Immersive mode: no navbar, no padding, full viewport
        return (
            <div className="flex h-[100dvh] flex-col bg-white text-[#151714]">
                {children}
            </div>
        )
    }

    return (
        <div className="flex h-[100dvh] flex-col bg-white text-gray-950 dark:bg-gray-950 dark:text-gray-100">
            <TopNavbar />
            <main className={
                isFullWidth
                    ? 'flex flex-1 flex-col overflow-hidden'
                    : 'container mx-auto min-h-0 w-full flex-1 overflow-auto px-4 py-6'
            }>
                {children}
            </main>
        </div>
    )
}
