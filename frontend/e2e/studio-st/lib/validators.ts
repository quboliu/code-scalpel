/* 每引擎的确定性产物判定器。原则：能真实渲染的就真实渲染（graphviz wasm、
   d2/plantuml 走后端渲染代理、mermaid 在真实 chromium 里 parse），其余做
   严格结构校验。返回 null = 合法；返回 string = 违规原因（作为断言失败信息）。 */

import { API } from './driver'

export type Verdict = string | null

/* ---------- drawio：mxXML 结构校验（对齐后端 ValidateDrawioXML 的硬规则） ---------- */
export function validateDrawio(source: string): Verdict {
  const s = source.trim()
  if (!s) return 'empty source'
  if (!s.startsWith('<mxfile') && !s.startsWith('<mxGraphModel')) return `not mxXML: ${s.slice(0, 60)}`
  if (!s.endsWith('</mxfile>') && !s.endsWith('</mxGraphModel>')) return 'XML 未闭合（半截输出）'
  if (/geometry="/.test(s)) return '非法 geometry 属性写法（必须是 mxGeometry 子元素）'
  const ids = [...s.matchAll(/<mxCell[^>]*\bid="([^"]+)"/g)].map((m) => m[1])
  if (!ids.includes('0') || !ids.includes('1')) return '缺底座 cell 0/1'
  const dup = ids.find((id, i) => ids.indexOf(id) !== i)
  if (dup) return `id 重复: ${dup}`
  const idSet = new Set(ids)
  for (const m of s.matchAll(/<mxCell[^>]*\bedge="1"[^>]*>/g)) {
    const tag = m[0]
    const src = /\bsource="([^"]+)"/.exec(tag)?.[1]
    const tgt = /\btarget="([^"]+)"/.exec(tag)?.[1]
    if (!src || !tgt) return `edge 缺 source/target: ${tag.slice(0, 80)}`
    if (!idSet.has(src) || !idSet.has(tgt)) return `edge 悬空引用: ${src}->${tgt}`
  }
  for (const m of s.matchAll(/<mxCell[^>]*\bvertex="1"[^>]*(\/>|>)/g)) {
    if (m[1] === '/>') return `vertex 自闭合缺 mxGeometry: ${m[0].slice(0, 80)}`
  }
  // 未转义裸 & （合法转义序列之外）
  if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(s)) return '未转义的裸 &'
  return null
}

/* ---------- excalidraw：骨架 JSON 校验 ---------- */
export function validateExcalidraw(source: string): Verdict {
  let doc: any
  try {
    doc = JSON.parse(source)
  } catch (e) {
    return `JSON 非法: ${e}`
  }
  if (doc?.type !== 'excalidraw' || !Array.isArray(doc.elements)) return '缺 type/elements 骨架'
  if (doc.elements.length === 0) return 'elements 为空'
  const ids = new Set(doc.elements.map((e: any) => e.id).filter(Boolean))
  for (const el of doc.elements) {
    // 判定语义 = 产品真实可用性（与 lib/studio/excalidrawNormalize 对齐）：
    // - bound text（containerId 定位）与「有绑定或有效 points 的线性元素」缺 x/y
    //   属可恢复形态（产品两道 normalize 防线会推导），放行；
    // - NaN/Infinity 值、无绑定无 points 的缺坐标属不可恢复，拦。
    // 曾用 `el[k] != null &&` 宽松判断——连不可恢复的缺失也放行（画布 NaN 崩空白）。
    const boundText = el.type === 'text' && typeof el.containerId === 'string' && el.containerId
    const linear = el.type === 'arrow' || el.type === 'line'
    const hasBinding = !!(el.startBinding ?? el.endBinding ?? el.start ?? el.end)
    const recoverablePoints =
      Array.isArray(el.points) &&
      el.points.length >= 2 &&
      el.points.every((pt: unknown) => Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
    const recoverableLinear = linear && (hasBinding || recoverablePoints)
    for (const k of ['x', 'y']) {
      if (el[k] == null && (boundText || recoverableLinear)) continue
      if (!Number.isFinite(el[k])) return `元素 ${el.id ?? el.type} 坐标 ${k} 缺失或非有限数值`
    }
    if (el.type === 'arrow') {
      const s = el.start?.id
      const t = el.end?.id
      if (s && !ids.has(s)) return `arrow start 悬空: ${s}`
      if (t && !ids.has(t)) return `arrow end 悬空: ${t}`
    }
  }
  return null
}

/* ---------- markmap：markdown 结构 ---------- */
export function validateMarkmap(source: string): Verdict {
  const roots = source.split('\n').filter((l) => /^# /.test(l))
  if (roots.length !== 1) return `根节点数 = ${roots.length}，须恰为 1`
  let prev = 1
  for (const l of source.split('\n')) {
    const m = /^(#{1,6}) /.exec(l)
    if (!m) continue
    const depth = m[1].length
    if (depth > prev + 1) return `标题层级跳档: ${prev} → ${depth}（${l.slice(0, 40)}）`
    prev = depth
  }
  return null
}

/* ---------- markdown：产物契约（无围栏包裹、无寒暄） ---------- */
export function validateMarkdownDoc(source: string): Verdict {
  const s = source.trim()
  if (!s) return 'empty'
  if (s.startsWith('```')) return '整篇被代码围栏包裹'
  if (/^(好的|遵照|以下是|下面是|我将|我来|Here is|Sure)/.test(s)) return `寒暄前缀泄漏: ${s.slice(0, 30)}`
  return null
}

/* ---------- d2 / plantuml：后端真实渲染 ---------- */
export async function validateViaRender(token: string, engine: 'd2' | 'plantuml', source: string): Promise<Verdict> {
  const res = await fetch(`${API}/render/${engine}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Authorization: `Bearer ${token}` },
    body: source,
  })
  if (res.ok) return null
  return `${engine} 渲染失败 ${res.status}: ${(await res.text()).slice(0, 200)}`
}

/* ---------- graphviz：wasm 真实渲染 ---------- */
export async function validateGraphviz(source: string): Promise<Verdict> {
  try {
    const { instance } = await import('@viz-js/viz')
    const viz = await instance()
    viz.renderString(source, { format: 'svg' })
    return null
  } catch (e) {
    return `graphviz 渲染失败: ${String(e).slice(0, 200)}`
  }
}

/* ---------- mermaid：真实 chromium 里 parse（node_modules 本地 UMD，无网络依赖） ---------- */
import type { Page } from '@playwright/test'

export async function validateMermaid(page: Page, source: string): Promise<Verdict> {
  await page.goto('about:blank')
  await page.addScriptTag({ path: require.resolve('mermaid/dist/mermaid.min.js') })
  return page.evaluate(async (src) => {
    try {
      // @ts-expect-error mermaid 全局来自 UMD
      await window.mermaid.parse(src)
      return null
    } catch (e: any) {
      return `mermaid parse 失败: ${String(e?.message ?? e).slice(0, 200)}`
    }
  }, source)
}

/* ---------- 通用契约 ---------- */
export function validateChatContract(chatText: string): Verdict {
  if (/```/.test(chatText)) return '聊天回复泄漏了 ``` 围栏源码'
  return null
}
