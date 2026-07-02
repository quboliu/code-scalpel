import { describe, expect, it } from 'vitest'

import {
  drawioLoadPayload,
  drawioPageIds,
  isMergeSyncExportParentEvent,
  nextDrawioLoadAction,
  sameDrawioDocumentIdentity,
} from './drawioBoardProtocol'

const EMPTY_PLACEHOLDER = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>'
const DOC_A = '<mxfile><diagram id="d1" name="Page-1"><mxGraphModel/></diagram></mxfile>'
const DOC_A_PATCHED = '<mxfile><diagram id="d1" name="Page-1"><mxGraphModel>patched</mxGraphModel></diagram></mxfile>'
const DOC_B = '<mxfile><diagram id="d2" name="Page-1"><mxGraphModel/></diagram></mxfile>'

describe('DrawioBoard embed protocol helpers', () => {
  it('extracts page ids from an mxfile document', () => {
    expect(drawioPageIds(DOC_A)).toEqual(['d1'])
    expect(drawioPageIds(EMPTY_PLACEHOLDER)).toEqual([])
    expect(drawioPageIds(undefined)).toEqual([])
  })

  it('only treats same-page-id documents as the same identity', () => {
    expect(sameDrawioDocumentIdentity(DOC_A, DOC_A_PATCHED)).toBe(true)
    expect(sameDrawioDocumentIdentity(DOC_A, DOC_B)).toBe(false)
    expect(sameDrawioDocumentIdentity(EMPTY_PLACEHOLDER, DOC_A)).toBe(false)
    expect(sameDrawioDocumentIdentity(null, DOC_A)).toBe(false)
  })

  it('merges an in-place edit of the same document but loads a different one', () => {
    expect(nextDrawioLoadAction(null, DOC_A)).toBe('load')
    expect(nextDrawioLoadAction(EMPTY_PLACEHOLDER, DOC_A)).toBe('load')
    expect(nextDrawioLoadAction(DOC_A, DOC_A_PATCHED)).toBe('merge')
    expect(nextDrawioLoadAction(DOC_A, DOC_B)).toBe('load')
    expect(nextDrawioLoadAction(DOC_A, DOC_A_PATCHED, true)).toBe('load')
  })

  it('keeps load-only flags off merge payloads', () => {
    expect(drawioLoadPayload('<mxfile />', 'load')).toEqual({
      action: 'load',
      xml: '<mxfile />',
      autosave: 1,
      exportProtocol: true,
    })
    expect(drawioLoadPayload('<mxfile />', 'merge')).toEqual({
      action: 'merge',
      xml: '<mxfile />',
    })
  })

  it('recognizes deterministic exports requested after merge acks', () => {
    expect(isMergeSyncExportParentEvent('merge-sync-export-3')).toBe(true)
    expect(isMergeSyncExportParentEvent('vision-export-3')).toBe(false)
    expect(isMergeSyncExportParentEvent(undefined)).toBe(false)
  })
})
