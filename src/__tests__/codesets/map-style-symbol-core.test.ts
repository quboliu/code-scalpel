import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import {
    buildLayers,
    SYMBOL_CORE_LAYER_ID,
    SYMBOL_LABEL_LAYER_ID,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style'

describe('map symbol layers', () => {
    it('keeps symbol core outside MapLibre collision placement', () => {
        const layers = buildLayers(4)
        const core = layers.find((layer) => layer.id === SYMBOL_CORE_LAYER_ID) as any
        const label = layers.find((layer) => layer.id === SYMBOL_LABEL_LAYER_ID) as any

        expect(core).toBeTruthy()
        expect(core.type).toBe('symbol')
        expect(core.layout['icon-allow-overlap']).toBe(true)
        expect(core.layout['icon-ignore-placement']).toBe(true)
        expect(core.layout['text-field']).toBeUndefined()
        expect(JSON.stringify(core.filter)).toContain('revealZoom')
        expect(JSON.stringify(core.filter)).toContain('minSymbolZoom')

        expect(label).toBeTruthy()
        expect(label.type).toBe('symbol')
        expect(label.layout['text-field']).toBeTruthy()
        expect(label.layout['icon-image']).toBeUndefined()
        expect(label.layout['text-allow-overlap']).toBe(false)
    })

    it('does not keep the old collision-bound symbol layer id', () => {
        const ids = buildLayers(4).map((layer) => layer.id)
        expect(ids).not.toContain('symbol')
        expect(ids).toContain(SYMBOL_CORE_LAYER_ID)
        expect(ids).toContain(SYMBOL_LABEL_LAYER_ID)
    })

    it('keeps interaction queries away from the collision-prone label layer', () => {
        const source = readFileSync(
            join(process.cwd(), 'src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx'),
            'utf8',
        )

        expect(source).not.toMatch(/layers:\s*\[[^\]]*SYMBOL_LABEL_LAYER_ID/)
        expect(source).not.toMatch(/map\.on\('click',\s*SYMBOL_LABEL_LAYER_ID/)
        expect(source).not.toContain("layers: ['symbol']")
        expect(source).not.toContain("map.on('click', 'symbol'")
    })
})
