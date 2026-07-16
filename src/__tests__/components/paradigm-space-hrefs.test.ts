import { describe, expect, it } from 'vitest'

import { instanceListHref, paradigmAssetHref, paradigmSpaceHref } from '@/components/paradigms/paradigm-ui'
import type { ParadigmAssetKind } from '@/lib/api'

const KINDS: ParadigmAssetKind[] = ['codeset', 'document', 'diagram']

describe('范式镜像空间路由映射', () => {
    it('实例列表页与范式空间页一一对应', () => {
        expect(instanceListHref('codeset')).toBe('/codesets')
        expect(instanceListHref('document')).toBe('/doc-collections')
        expect(instanceListHref('diagram')).toBe('/diagram-sets')

        expect(paradigmSpaceHref('codeset')).toBe('/paradigms/codeset')
        expect(paradigmSpaceHref('document')).toBe('/paradigms/document')
        expect(paradigmSpaceHref('diagram')).toBe('/paradigms/diagram')
    })

    it('实例详情 href 与实例列表页同前缀（翻转来回不迷路）', () => {
        for (const kind of KINDS) {
            expect(paradigmAssetHref(kind, 'abc')).toBe(`${instanceListHref(kind)}/abc`)
        }
    })

    it('空间路由不与范式详情动态段撞名（kind 不是 UUID 形状）', () => {
        for (const kind of KINDS) {
            expect(kind).not.toMatch(/^[0-9a-f]{8}-/)
        }
    })
})
