import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CsvGrid } from '@/app/(dashboard)/codesets/[id]/space/_components/editors/CsvGrid'

vi.mock('react-virtuoso', () => {
    const TableVirtuoso = ({ data, fixedHeaderContent, itemContent, components, style }: any) => {
        const Table = components?.Table ?? ((props: any) => <table {...props} />)
        const TableRow = components?.TableRow ?? ((props: any) => <tr {...props} />)
        return (
            <div data-testid="mock-virtuoso" style={style}>
                <Table>
                    <thead>{fixedHeaderContent?.()}</thead>
                    <tbody>
                        {data.map((row: string[], index: number) => (
                            <TableRow key={`r-${index}`} item={row}>
                                {itemContent(index, row)}
                            </TableRow>
                        ))}
                    </tbody>
                </Table>
            </div>
        )
    }

    return { TableVirtuoso }
})

function setup(readOnly = false) {
    const setDraft = vi.fn()
    const view = render(
        <CsvGrid
            draft={'h1,h2\nr1c1,r1c2\nr2c1,r2c2\n'}
            setDraft={setDraft}
            readOnly={readOnly}
        />
    )

    const getCell = () => screen.getByText('r1c1').closest('td') as HTMLTableCellElement
    const getInput = () => view.container.querySelector('input') as HTMLInputElement | null
    const getGrid = () => view.container.querySelector('div.flex.h-full.flex-col.outline-none') as HTMLDivElement

    return { ...view, getCell, getGrid, getInput, setDraft }
}

describe('CsvGrid interactions', () => {
    it('enters edit mode on double-click for an unfocused cell', () => {
        const { getCell, getInput } = setup()

        fireEvent.doubleClick(getCell())

        expect(getInput()).toBeTruthy()
    })

    it('keeps single-click then single-click to enter edit mode', () => {
        const { getCell, getInput } = setup()

        fireEvent.click(getCell())
        expect(getInput()).toBeNull()

        fireEvent.click(getCell())
        expect(getInput()).toBeTruthy()
    })

    it('keeps keyboard F2 / Enter edit entry unchanged', () => {
        const { getCell, getGrid, getInput } = setup()

        fireEvent.click(getCell())
        fireEvent.keyDown(getGrid(), { key: 'F2' })
        expect(getInput()).toBeTruthy()

        fireEvent.keyDown(getInput() as HTMLInputElement, { key: 'Escape' })
        expect(getInput()).toBeNull()

        fireEvent.keyDown(getGrid(), { key: 'Enter' })
        expect(getInput()).toBeTruthy()
    })

    it('keeps readOnly guard unchanged', () => {
        const { getCell, getInput } = setup(true)

        fireEvent.doubleClick(getCell())

        expect(getInput()).toBeNull()
    })
})
