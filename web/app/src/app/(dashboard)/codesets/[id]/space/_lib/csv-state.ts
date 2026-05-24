import { normalizeCsvInput, parseCsvContent, stringifyCsvContent } from './csv'

export interface CsvState {
    rows: string[][]
    rowIds: string[]
}

const MIN_COLS = 2

function makeId(): string {
    const g = globalThis as { crypto?: { randomUUID?: () => string } }
    if (g.crypto?.randomUUID) return g.crypto.randomUUID()
    return `r-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`
}

export function createState(text: string): CsvState {
    const normalized = normalizeCsvInput(text)
    const rows = parseCsvContent(normalized || '')
    const rectified = ensureRect(rows)
    return {
        rows: rectified,
        rowIds: rectified.map(() => makeId()),
    }
}

export function serialize(state: CsvState): string {
    return stringifyCsvContent(state.rows)
}

// 行级 structural sharing：除改动行外，其它行 ref 不变。
// React 列表用 rowId 作 key，未改动行不会触发 row component 重渲染。
export function setCell(state: CsvState, r: number, c: number, val: string): CsvState {
    if (r < 0 || r >= state.rows.length) return state
    const targetRow = state.rows[r]
    const currentVal = targetRow[c] ?? ''
    if (currentVal === val && c < targetRow.length) return state

    const nextRow = ensureRowWidth([...targetRow], c + 1)
    nextRow[c] = val
    const nextRows = state.rows.map((row, i) => (i === r ? nextRow : row))
    return { rows: nextRows, rowIds: state.rowIds }
}

export function insertRowAfter(state: CsvState, afterIndex: number): CsvState {
    const cols = columnCount(state.rows)
    const blank = new Array(cols).fill('')
    const insertAt = Math.min(state.rows.length, Math.max(0, afterIndex + 1))
    const nextRows = [...state.rows.slice(0, insertAt), blank, ...state.rows.slice(insertAt)]
    const nextIds = [...state.rowIds.slice(0, insertAt), makeId(), ...state.rowIds.slice(insertAt)]
    return { rows: nextRows, rowIds: nextIds }
}

export function appendRow(state: CsvState): CsvState {
    return insertRowAfter(state, state.rows.length - 1)
}

export function removeRowAt(state: CsvState, index: number): CsvState {
    if (state.rows.length <= 1) return state
    if (index < 0 || index >= state.rows.length) return state
    return {
        rows: [...state.rows.slice(0, index), ...state.rows.slice(index + 1)],
        rowIds: [...state.rowIds.slice(0, index), ...state.rowIds.slice(index + 1)],
    }
}

export function addColumn(state: CsvState): CsvState {
    const nextRows = state.rows.map((row) => [...row, ''])
    return { rows: nextRows, rowIds: state.rowIds }
}

export function removeColumn(state: CsvState): CsvState {
    const cols = columnCount(state.rows)
    if (cols <= MIN_COLS) return state
    const nextRows = state.rows.map((row) => row.slice(0, row.length - 1))
    return { rows: nextRows, rowIds: state.rowIds }
}

export function columnCount(rows: string[][]): number {
    return Math.max(MIN_COLS, ...rows.map((row) => row.length))
}

export function byteSize(text: string): number {
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(text).length
    }
    return text.length
}

function ensureRect(rows: string[][]): string[][] {
    const cols = columnCount(rows)
    return rows.map((row) => {
        if (row.length === cols) return row
        const next = [...row]
        while (next.length < cols) next.push('')
        return next
    })
}

function ensureRowWidth(row: string[], minWidth: number): string[] {
    while (row.length < minWidth) row.push('')
    return row
}
