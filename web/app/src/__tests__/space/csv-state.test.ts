import { describe, expect, it } from 'vitest'

import {
    addColumn,
    appendRow,
    byteSize,
    columnCount,
    createState,
    insertRowAfter,
    removeColumn,
    removeRowAt,
    serialize,
    setCell,
} from '@/app/(dashboard)/codesets/[id]/space/_lib/csv-state'

const SAMPLE = 'h1,h2,h3\na,b,c\nd,e,f'

describe('csv-state', () => {
    it('parses & rectifies on create; rowIds match row count', () => {
        const s = createState(SAMPLE)
        expect(s.rows).toEqual([
            ['h1', 'h2', 'h3'],
            ['a', 'b', 'c'],
            ['d', 'e', 'f'],
        ])
        expect(s.rowIds).toHaveLength(3)
        expect(new Set(s.rowIds).size).toBe(3)
    })

    it('setCell preserves row refs for non-edited rows (structural sharing)', () => {
        const s = createState(SAMPLE)
        const next = setCell(s, 1, 1, 'BB')
        expect(next.rows[1]).not.toBe(s.rows[1])
        expect(next.rows[0]).toBe(s.rows[0])
        expect(next.rows[2]).toBe(s.rows[2])
        expect(next.rowIds).toBe(s.rowIds)
        expect(next.rows[1][1]).toBe('BB')
    })

    it('setCell returns same state when no change', () => {
        const s = createState(SAMPLE)
        const next = setCell(s, 1, 1, 'b')
        expect(next).toBe(s)
    })

    it('setCell pads narrow row to fit cell', () => {
        const s = createState('a,b\nx')
        const next = setCell(s, 1, 1, 'Y')
        expect(next.rows[1]).toEqual(['x', 'Y'])
    })

    it('insertRowAfter inserts blank row with rect columns', () => {
        const s = createState(SAMPLE)
        const next = insertRowAfter(s, 0)
        expect(next.rows).toHaveLength(4)
        expect(next.rows[1]).toEqual(['', '', ''])
        expect(next.rowIds[1]).toBeDefined()
        expect(next.rowIds[1]).not.toEqual(s.rowIds[1])
        expect(next.rowIds[0]).toBe(s.rowIds[0])
    })

    it('appendRow adds at end', () => {
        const s = createState(SAMPLE)
        const next = appendRow(s)
        expect(next.rows).toHaveLength(4)
        expect(next.rows[3]).toEqual(['', '', ''])
    })

    it('removeRowAt removes; refuses to empty', () => {
        const s = createState(SAMPLE)
        const next = removeRowAt(s, 1)
        expect(next.rows.map((r) => r[0])).toEqual(['h1', 'd'])
        expect(next.rowIds).toHaveLength(2)

        const single = createState('only')
        const stillSingle = removeRowAt(single, 0)
        expect(stillSingle).toBe(single)
    })

    it('addColumn / removeColumn keep MIN_COLS=2 lower bound', () => {
        const s = createState('a,b\nc,d')
        expect(columnCount(s.rows)).toBe(2)
        const noShrink = removeColumn(s)
        expect(noShrink).toBe(s)

        const wider = addColumn(s)
        expect(columnCount(wider.rows)).toBe(3)
        const back = removeColumn(wider)
        expect(columnCount(back.rows)).toBe(2)
    })

    it('serialize roundtrips simple sample', () => {
        const s = createState(SAMPLE)
        expect(serialize(s)).toBe(SAMPLE)
    })

    it('serialize handles quoted / multiline / delimiter cells', () => {
        const tricky = 'a,b\n"x,y","line1\nline2"'
        const s = createState(tricky)
        expect(s.rows[1]).toEqual(['x,y', 'line1\nline2'])
        expect(serialize(s)).toBe(tricky)
    })

    it('byteSize uses UTF-8 length', () => {
        expect(byteSize('abc')).toBe(3)
        expect(byteSize('中文')).toBe(6)
    })
})
