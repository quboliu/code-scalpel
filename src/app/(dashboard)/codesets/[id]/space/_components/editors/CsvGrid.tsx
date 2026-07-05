'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TableVirtuoso } from 'react-virtuoso'

import {
    addColumn,
    appendRow,
    columnCount,
    createState,
    type CsvState,
    insertRowAfter,
    removeColumn,
    removeRowAt,
    serialize,
    setCell,
} from '../../_lib/csv-state'

interface Props {
    draft: string
    setDraft: (next: string) => void
    readOnly?: boolean
}

interface Focus {
    r: number
    c: number
}

const HISTORY_DEPTH = 50
const FOCUS_KEY_ENTER = 'Enter'
const FOCUS_KEY_TAB = 'Tab'
const FOCUS_KEY_ESC = 'Escape'
const FOCUS_KEY_F2 = 'F2'

export function CsvGrid({ draft, setDraft, readOnly = false }: Props) {
    const [state, setState] = useState<CsvState>(() => createState(draft))
    const [focus, setFocus] = useState<Focus | null>(null)
    const [editing, setEditing] = useState<Focus | null>(null)
    const [editingValue, setEditingValue] = useState('')

    const lastSerializedRef = useRef<string>(serialize(state))
    const pastRef = useRef<CsvState[]>([])
    const futureRef = useRef<CsvState[]>([])
    const composingRef = useRef(false)
    const scrollerRef = useRef<HTMLDivElement | null>(null)
    // pendingFlush=true 表示内部 state 已变但 setDraft 还没 flush。
    // external draft useEffect 在此期间不要回退内部 state，避免吞掉本地未保存改动。
    const pendingFlushRef = useRef(false)
    const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    // External draft 变化时（同 path 内的 revision 回滚等）才重置内部 state。
    // 切文件由父级 key={path} 强制 remount 兜底，不走这条路径。
    // - 自家 commit 写出的 text 由 lastSerializedRef 兜住
    // - 自家 commit 后 setDraft 还没 fire 时由 pendingFlushRef 兜住
    useEffect(() => {
        if (draft === lastSerializedRef.current) return
        if (pendingFlushRef.current) return
        const fresh = createState(draft)
        setState(fresh)
        lastSerializedRef.current = serialize(fresh)
        pastRef.current = []
        futureRef.current = []
        setFocus(null)
        setEditing(null)
        setEditingValue('')
    }, [draft])

    // 卸载时仅清 timer。不做 unmount-flush：组件由 key={path} 切换驱动 remount，
    // 此时 props.setDraft 在父 hook 内仍是同一引用但 selectedPath 已变；强行
    // setDraft(旧文件序列化) 会把旧内容写到新 path，造成跨文件污染。
    // 200ms 内切文件可能丢失最末 commit —— 与 markdown live 800ms debounce 同量级。
    useEffect(() => () => {
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current)
    }, [])

    const cols = columnCount(state.rows)

    // 编辑期 O(M)（仅改动行 clone）；stringify O(N×M) 由 effect 200ms debounce
    // 集中执行，多次连击 commit 只跑一次序列化。
    const commitState = useCallback((next: CsvState, opts?: { recordHistory?: boolean }) => {
        if (opts?.recordHistory !== false) {
            pastRef.current = [...pastRef.current.slice(-HISTORY_DEPTH + 1), state]
            futureRef.current = []
        }
        setState(next)
        pendingFlushRef.current = true
    }, [state])

    useEffect(() => {
        if (!pendingFlushRef.current) return
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current)
        flushTimerRef.current = setTimeout(() => {
            const text = serialize(state)
            lastSerializedRef.current = text
            pendingFlushRef.current = false
            setDraft(text)
        }, 200)
    }, [state, setDraft])

    const startEdit = useCallback((r: number, c: number) => {
        if (readOnly) return
        setFocus({ r, c })
        setEditing({ r, c })
        setEditingValue(state.rows[r]?.[c] ?? '')
    }, [readOnly, state.rows])

    const cancelEdit = useCallback(() => {
        setEditing(null)
        setEditingValue('')
    }, [])

    // commitEdit：把 editingValue 写入 cell；可选移动焦点
    const commitEdit = useCallback((moveTo?: Focus | null) => {
        if (!editing) return
        const { r, c } = editing
        const current = state.rows[r]?.[c] ?? ''
        if (current !== editingValue) {
            const next = setCell(state, r, c, editingValue)
            commitState(next)
        }
        if (moveTo) {
            setFocus(moveTo)
            setEditing(null)
            setEditingValue('')
        } else {
            setEditing(null)
            setEditingValue('')
        }
    }, [commitState, editing, editingValue, state])

    const moveFocus = useCallback((dr: number, dc: number) => {
        setFocus((prev) => {
            const base = prev ?? { r: 0, c: 0 }
            const r = clamp(base.r + dr, 0, state.rows.length - 1)
            const c = clamp(base.c + dc, 0, cols - 1)
            return { r, c }
        })
    }, [cols, state.rows.length])

    const undo = useCallback(() => {
        if (readOnly) return
        if (pastRef.current.length === 0) return
        const prev = pastRef.current[pastRef.current.length - 1]
        pastRef.current = pastRef.current.slice(0, -1)
        futureRef.current = [state, ...futureRef.current.slice(0, HISTORY_DEPTH - 1)]
        setState(prev)
        pendingFlushRef.current = true
        setEditing(null)
        setEditingValue('')
    }, [readOnly, state])

    const redo = useCallback(() => {
        if (readOnly) return
        if (futureRef.current.length === 0) return
        const next = futureRef.current[0]
        futureRef.current = futureRef.current.slice(1)
        pastRef.current = [...pastRef.current.slice(-HISTORY_DEPTH + 1), state]
        setState(next)
        pendingFlushRef.current = true
        setEditing(null)
        setEditingValue('')
    }, [readOnly, state])

    // 焦点态键盘（未在编辑）
    const onGridKeyDown = useCallback((event: React.KeyboardEvent) => {
        if (editing) return
        const mod = event.ctrlKey || event.metaKey
        if (mod && (event.key === 'z' || event.key === 'Z')) {
            event.preventDefault()
            if (event.shiftKey) redo()
            else undo()
            return
        }
        if (mod && (event.key === 'y' || event.key === 'Y')) {
            event.preventDefault()
            redo()
            return
        }
        if (!focus) return
        switch (event.key) {
            case 'ArrowUp':
                event.preventDefault()
                moveFocus(-1, 0)
                return
            case 'ArrowDown':
                event.preventDefault()
                moveFocus(1, 0)
                return
            case 'ArrowLeft':
                event.preventDefault()
                moveFocus(0, -1)
                return
            case 'ArrowRight':
                event.preventDefault()
                moveFocus(0, 1)
                return
            case FOCUS_KEY_F2:
            case FOCUS_KEY_ENTER:
                event.preventDefault()
                startEdit(focus.r, focus.c)
                return
            default:
                return
        }
    }, [editing, focus, moveFocus, redo, startEdit, undo])

    // 编辑态键盘
    const onCellInputKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.nativeEvent.isComposing || composingRef.current) return
        if (!editing) return
        const { r, c } = editing
        if (event.key === FOCUS_KEY_ENTER) {
            event.preventDefault()
            const nr = event.shiftKey ? r - 1 : r + 1
            const target = nr >= 0 && nr < state.rows.length ? { r: nr, c } : { r, c }
            commitEdit(target)
            return
        }
        if (event.key === FOCUS_KEY_TAB) {
            event.preventDefault()
            const nc = event.shiftKey ? c - 1 : c + 1
            const target = nc >= 0 && nc < cols ? { r, c: nc } : { r, c }
            commitEdit(target)
            return
        }
        if (event.key === FOCUS_KEY_ESC) {
            event.preventDefault()
            cancelEdit()
            return
        }
    }, [cancelEdit, cols, commitEdit, editing, state.rows.length])

    const onAddRow = () => commitState(appendRow(state))
    const onRemoveRow = () => {
        const target = focus?.r ?? state.rows.length - 1
        commitState(removeRowAt(state, target))
    }
    const onAddCol = () => commitState(addColumn(state))
    const onRemoveCol = () => commitState(removeColumn(state))
    const onInsertRowBelow = () => {
        const after = focus?.r ?? state.rows.length - 1
        commitState(insertRowAfter(state, after))
    }

    const data = useMemo(() => state.rows.slice(1), [state.rows])

    // task 202607052110：固定列宽。按「列数变化时」的内容采样一次性计算，
    // 之后编辑单元格不再回流列宽（视觉稳定）；长内容靠 wrap 撑行高。
    // CJK 字符按 1.9 倍宽估算，钳制在 [140, 360] px。
    const colWidths = useMemo(() => {
        const sample = state.rows.slice(0, 80)
        return Array.from({ length: cols }, (_v, c) => {
            let maxUnits = 6
            for (const row of sample) {
                const cell = row[c] ?? ''
                let units = 0
                for (const ch of cell) units += ch.charCodeAt(0) > 0x7f ? 1.9 : 1
                if (units > maxUnits) maxUnits = units
            }
            return Math.round(Math.min(360, Math.max(140, maxUnits * 7.6 + 26)))
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cols])
    const tableWidth = useMemo(() => colWidths.reduce((a, b) => a + b, 0), [colWidths])

    const renderCell = (r: number, c: number, isHeader = false) => {
        const cellValue = state.rows[r]?.[c] ?? ''
        const isFocused = focus?.r === r && focus?.c === c
        const isEditing = editing?.r === r && editing?.c === c
        const Cell = isHeader ? 'th' : 'td'
        const baseClass = isHeader
            ? 'sticky top-0 z-10 bg-muted border-b border-r border-border px-3 py-2 text-left font-medium'
            : 'border-b border-r border-border px-3 py-2 align-top'
        const focusedClass = isFocused && !isEditing ? 'outline outline-2 outline-primary -outline-offset-2' : ''
        return (
            <Cell
                key={`${isHeader ? 'h' : 'c'}-${c}`}
                className={`${baseClass} ${focusedClass}`}
                // 用 click 承担“先聚焦、再进入编辑”：
                // 避免在 mousedown 阶段 setFocus 导致 cell 过早重渲染，
                // 影响双击事件链稳定性。
                onMouseDown={() => {
                    if (isEditing) return
                }}
                onClick={() => {
                    if (isEditing) return
                    if (isFocused && !readOnly) {
                        startEdit(r, c)
                        return
                    }
                    setFocus({ r, c })
                }}
                onDoubleClick={() => {
                    if (readOnly) return
                    startEdit(r, c)
                }}
            >
                {isEditing ? (
                    <input
                        value={editingValue}
                        onChange={(event) => setEditingValue(event.target.value)}
                        onKeyDown={onCellInputKeyDown}
                        onCompositionStart={() => { composingRef.current = true }}
                        onCompositionEnd={() => { composingRef.current = false }}
                        onBlur={() => { commitEdit(null) }}
                        autoFocus
                        className="w-full bg-transparent outline-none"
                    />
                ) : (
                    <span className="block min-h-[1.25rem] cursor-text whitespace-pre-wrap break-words">
                        {cellValue}
                    </span>
                )}
            </Cell>
        )
    }

    const fixedHeaderContent = () => {
        return (
            <tr>
                {Array.from({ length: cols }, (_v, c) => renderCell(0, c, true))}
            </tr>
        )
    }

    const itemContent = (index: number, _row: string[]) => {
        const r = index + 1
        return (
            <>
                {Array.from({ length: cols }, (_v, c) => renderCell(r, c, false))}
            </>
        )
    }

    return (
        <div
            className="flex h-full flex-col outline-none"
            tabIndex={0}
            onKeyDown={onGridKeyDown}
            onFocus={() => {
                if (!focus && state.rows.length > 0) setFocus({ r: 0, c: 0 })
            }}
        >
            <div className="mb-2 flex items-center justify-end gap-2 border-b border-border px-2 py-1 text-xs">
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={onInsertRowBelow}
                    disabled={readOnly}
                    title="在焦点行下方插入"
                >
                    + 行
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={onAddCol}
                    disabled={readOnly}
                >
                    + 列
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={onRemoveRow}
                    disabled={readOnly || state.rows.length <= 1}
                    title="删除焦点所在行"
                >
                    − 行
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={onRemoveCol}
                    disabled={readOnly || cols <= 2}
                >
                    − 列
                </button>
                <span className="ml-2 text-muted-foreground">
                    {state.rows.length - 1} 行 × {cols} 列
                </span>
            </div>

            <div className="min-h-0 flex-1" ref={scrollerRef}>
                <TableVirtuoso
                    data={data}
                    fixedHeaderContent={fixedHeaderContent}
                    itemContent={itemContent}
                    computeItemKey={(index) => state.rowIds[index + 1] ?? `i-${index}`}
                    components={{
                        Table: ({ children, style, ...rest }) => (
                            <table
                                className="border-collapse text-sm"
                                style={{ ...style, width: tableWidth, tableLayout: 'fixed' }}
                                {...rest}
                            >
                                <colgroup>
                                    {colWidths.map((w, i) => (
                                        <col key={i} style={{ width: w }} />
                                    ))}
                                </colgroup>
                                {children}
                            </table>
                        ),
                        TableRow: ({ item: _item, ...props }) => <tr {...props} />,
                    }}
                    style={{ height: '100%' }}
                />
            </div>
        </div>
    )
}

function clamp(n: number, lo: number, hi: number): number {
    if (hi < lo) return lo
    return Math.max(lo, Math.min(hi, n))
}
