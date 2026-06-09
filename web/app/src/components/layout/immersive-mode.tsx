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
//   - '/graph-db/<id>'              → 首段为 'graph-db'
//   - '/graph-templates'            → 段为 'graph-templates'，不含 'graph'，正确排除
// 旧实现写的是顶层路由 '/files'，根本匹配不到嵌套的 '/codesets/<id>/files'，
// 导致 <main> 不是 flex 容器、子布局 flex-1 失效、编辑器高度塌缩。
function isFullWidthPath(pathname: string): boolean {
    const segments = pathname.split('/').filter(Boolean)
    if (segments[0] === 'graph-db') return true
    // space 路由（/codesets/<id>/space）也走全宽 flex 布局，否则默认 main
    // 的 overflow-auto 会把左右两栏的滚动 hijack 成 page 级整体滚动，
    // 用户感知就是"侧边栏和编辑器滑动绑死"。详见
    // tasks/202605231236-space-scroll-isolation/。
    //   - '/workbench/draw'             → 段含 'draw'（DrawShell 全屏画布）
    //   - '/workbench/doc'              → 段含 'doc'（DocWorkbenchShell IDE 布局；与 draw 对齐，
    //                                     避免被默认 main 的 max-w-[1440px] + py-6 截断/居中，
    //                                     导致共享 MyBucket 侧栏在 doc 下高度矮 40px、x 右移 62px。
    //                                     详见 tasks/202606021530-workbench-bucket-layout-consistency/）
    //   - '/workbench'(及 /workbench/code) → 段含 'workbench'：整个 Workbench 是常驻 MyBucket 侧栏的
    //                                     IDE 外壳，必须全宽。否则首页/code 子页落到默认居中 main，
    //                                     大屏上 bucket 侧栏左侧露出 max-w-[1440px] 的左 margin（空白）。
    return (
        segments.includes('workbench') ||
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
        <div className="flex h-[100dvh] flex-col bg-white text-[#151714]">
            <TopNavbar />
            <main className={
                isFullWidth
                    ? 'flex flex-1 flex-col overflow-hidden px-2 pb-2'
                    : 'mx-auto w-full max-w-[1440px] flex-1 min-h-0 overflow-auto px-5 py-6 sm:px-8 lg:px-10'
            }>
                {children}
            </main>
        </div>
    )
}
