'use client'

import { useEffect, useRef } from 'react'
import { Group, Panel, Separator, useGroupRef } from 'react-resizable-panels'
import type { LayoutState } from '../../hooks/useLayoutPersistence'
import { DEFAULT_PANEL_SIZES } from '../../lib/layout-defaults'

type Props = {
    state: LayoutState
    left: React.ReactNode
    center: React.ReactNode
    right: React.ReactNode
}

// Panel ids fed to react-resizable-panels v4 — these become the keys in the
// Layout map (getLayout / setLayout / defaultLayout).
const ID_LEFT = 'draw-v3-left'
const ID_CENTER = 'draw-v3-center'
const ID_RIGHT = 'draw-v3-right'

const DEFAULT_LAYOUT = {
    [ID_LEFT]: DEFAULT_PANEL_SIZES.left,
    [ID_CENTER]: DEFAULT_PANEL_SIZES.center,
    [ID_RIGHT]: DEFAULT_PANEL_SIZES.right,
}

/**
 * Draw V3 三栏可拖拽 / 折叠 / 全屏外壳，针对 react-resizable-panels v4 API。
 *
 * v4 的 collapse 不通过 Panel 自带的 collapsible 属性，而是通过 Group 的
 * imperative handle 把对应 Panel 的 layout 值置零；展开 = 写回先前尺寸。
 * 我们用 prevLayoutRef 在首次折叠前快照当前 Layout，便于反向恢复。
 *
 * 全屏模式 = 同时把 left / right 置零，给 center 100% 空间，但仍保留快照。
 */
export function ResizableShell({ state, left, center, right }: Props) {
    const groupRef = useGroupRef()
    const prevLayoutRef = useRef<Record<string, number> | null>(null)

    useEffect(() => {
        const group = groupRef.current
        if (!group) return

        const wantsHidden = (panel: 'left' | 'right') =>
            state.fullscreen || state.collapsed[panel]
        const anyHidden = wantsHidden('left') || wantsHidden('right')

        if (anyHidden) {
            // 第一次进入「折叠状态」时记下当前真实尺寸，便于退出时还原。
            if (!prevLayoutRef.current) {
                prevLayoutRef.current = group.getLayout()
            }
            const base = prevLayoutRef.current ?? DEFAULT_LAYOUT
            const leftSize = wantsHidden('left') ? 0 : (base[ID_LEFT] ?? DEFAULT_LAYOUT[ID_LEFT])
            const rightSize = wantsHidden('right') ? 0 : (base[ID_RIGHT] ?? DEFAULT_LAYOUT[ID_RIGHT])
            const centerSize = 100 - leftSize - rightSize
            group.setLayout({
                [ID_LEFT]: leftSize,
                [ID_CENTER]: Math.max(centerSize, 1),
                [ID_RIGHT]: rightSize,
            })
            return
        }

        // 两栏全展开：如果之前折叠过，恢复到快照；否则 group 自己维护当前 Layout 不动。
        if (prevLayoutRef.current) {
            group.setLayout(prevLayoutRef.current)
            prevLayoutRef.current = null
        }
    }, [groupRef, state.collapsed.left, state.collapsed.right, state.fullscreen])

    return (
        <div className="h-[calc(100vh-3.5rem-2.5rem)] bg-background text-foreground">
            <Group
                orientation="horizontal"
                groupRef={groupRef}
                defaultLayout={DEFAULT_LAYOUT}
                className="h-full w-full"
            >
                <Panel id={ID_LEFT} className="min-w-0 overflow-hidden">
                    {left}
                </Panel>
                <Separator className="w-px bg-border data-[separator-active]:bg-primary" />
                <Panel id={ID_CENTER} className="min-w-0 overflow-hidden">
                    {center}
                </Panel>
                <Separator className="w-px bg-border data-[separator-active]:bg-primary" />
                <Panel id={ID_RIGHT} className="min-w-0 overflow-hidden">
                    {right}
                </Panel>
            </Group>
        </div>
    )
}
