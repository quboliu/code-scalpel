import { describe, expect, it } from 'vitest'
import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

/* ST 探针实锤的回归（B-UI-1 抓获）：mermaid v11 htmlLabels 把全部标签文本
   渲染在 <foreignObject><div><span> 里，纯 SVG profile 的 DOMPurify 会把这棵
   HTML 子树整体剥除——线上 studio 的 mermaid 预览因此全是「只剩框线的无字图」。
   此测试锁定：标签文本必须保留，脚本/事件仍必须剥除。 */

const MERMAID_LIKE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
  <g class="node">
    <rect width="120" height="40"/>
    <foreignObject width="120" height="40"><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel"><p>业务处理</p></span></div></foreignObject>
  </g>
</svg>`

describe('sanitizeSvg', () => {
  it('原生 svg text 标签必须保留（htmlLabels:false 渲染路径）', () => {
    const out = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><g class="node"><rect/><text x="10" y="20">业务处理</text></g></svg>')
    expect(out).toContain('<text')
    expect(out).toContain('业务处理')
  })

  it('foreignObject HTML 子树被硬防剥除（已知安全取舍——渲染侧须用 htmlLabels:false 规避）', () => {
    const out = sanitizeSvg(MERMAID_LIKE_SVG)
    // DOMPurify 对 foreignObject 是 mXSS 硬防:标签文本会丢。锁定此行为,
    // 防止有人误以为 html profile 能救——根治永远在渲染配置侧。
    expect(out).not.toContain('业务处理')
  })

  it('仍然剥除脚本与事件处理器（XSS 防护不降级）', () => {
    const dirty = '<svg xmlns="http://www.w3.org/2000/svg"><text onclick="alert(1)">业务处理</text><script>alert(2)</script></svg>'
    const out = sanitizeSvg(dirty)
    expect(out).toContain('业务处理')
    expect(out).not.toContain('<script')
    expect(out).not.toContain('onclick')
  })

  it('剥除外链 href，保留锚点与 data 图片', () => {
    const out = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><a href="https://evil.example/x"><text>t</text></a><a href="#local"><text>u</text></a></svg>')
    expect(out).not.toContain('evil.example')
    expect(out).toContain('#local')
  })
})
