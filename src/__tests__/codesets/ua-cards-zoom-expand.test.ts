import { describe, expect, it } from 'vitest'

import { shouldAutoExpandFilesOnZoom } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsZoomExpand'

describe('Cards zoom auto-expand parity', () => {
    it('only expands files for active packages during zoom-in above the UA threshold', () => {
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: false,
            previousZoom: 0.9,
            nextZoom: 1.2,
            totalFiles: 4,
            expandedFiles: 0,
        })).toBe(false)
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: true,
            previousZoom: null,
            nextZoom: 1.15,
            totalFiles: 4,
            expandedFiles: 0,
        })).toBe(false)
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: true,
            previousZoom: 0.9,
            nextZoom: 1,
            totalFiles: 4,
            expandedFiles: 0,
        })).toBe(false)
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: true,
            previousZoom: 1.3,
            nextZoom: 1.1,
            totalFiles: 4,
            expandedFiles: 0,
        })).toBe(false)
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: true,
            previousZoom: 1.1,
            nextZoom: 1.1,
            totalFiles: 4,
            expandedFiles: 0,
        })).toBe(false)
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: true,
            previousZoom: 0.9,
            nextZoom: 1.15,
            totalFiles: 4,
            expandedFiles: 4,
        })).toBe(false)
        expect(shouldAutoExpandFilesOnZoom({
            hasActivePackage: true,
            previousZoom: 0.9,
            nextZoom: 1.15,
            totalFiles: 4,
            expandedFiles: 2,
        })).toBe(true)
    })
})
