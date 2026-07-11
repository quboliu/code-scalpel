import { describe, expect, it } from 'vitest'
import { lineRangeOfSlice, selectionRefId, selectionRefLabel } from './sourceSelection'

const DOC = 'alpha\nbeta\ngamma\ndelta'

describe('lineRangeOfSlice', () => {
  it('单行内选区', () => {
    expect(lineRangeOfSlice(DOC, 0, 5)).toEqual({ startLine: 1, endLine: 1 })
  })

  it('跨行选区', () => {
    // "beta\ngamma" → L2-L3
    expect(lineRangeOfSlice(DOC, 6, 16)).toEqual({ startLine: 2, endLine: 3 })
  })

  it('含尾随换行的整行选区归属其终结的行', () => {
    // "alpha\n" → L1，不是 L1-L2
    expect(lineRangeOfSlice(DOC, 0, 6)).toEqual({ startLine: 1, endLine: 1 })
  })

  it('末行无换行', () => {
    expect(lineRangeOfSlice(DOC, 17, 22)).toEqual({ startLine: 4, endLine: 4 })
  })

  it('空选区（from==to）退化为单点所在行', () => {
    expect(lineRangeOfSlice(DOC, 6, 6)).toEqual({ startLine: 2, endLine: 2 })
  })
})

describe('selectionRefLabel', () => {
  it('跨行段', () => {
    expect(selectionRefLabel('profile.md', { text: 'x', startLine: 12, endLine: 24 }, true)).toBe('profile.md · L12-L24')
  })

  it('单行', () => {
    expect(selectionRefLabel('profile.md', { text: 'x', startLine: 3, endLine: 3 }, false)).toBe('profile.md · L3')
  })

  it('无行号（阅读视图）', () => {
    expect(selectionRefLabel('profile.md', { text: 'x' }, true)).toBe('profile.md · 选中片段')
    expect(selectionRefLabel('profile.md', { text: 'x' }, false)).toBe('profile.md · selection')
  })
})

describe('selectionRefId', () => {
  it('同选区稳定、可去重', () => {
    const sel = { text: 'hello world', startLine: 2, endLine: 2 }
    expect(selectionRefId('n1', sel)).toBe(selectionRefId('n1', { ...sel }))
  })

  it('同行段不同内容（编辑后重选）算新引用', () => {
    const a = selectionRefId('n1', { text: 'old text', startLine: 2, endLine: 2 })
    const b = selectionRefId('n1', { text: 'new text', startLine: 2, endLine: 2 })
    expect(a).not.toBe(b)
  })

  it('不同文件不同 id', () => {
    const sel = { text: 'same', startLine: 1, endLine: 1 }
    expect(selectionRefId('n1', sel)).not.toBe(selectionRefId('n2', sel))
  })
})
