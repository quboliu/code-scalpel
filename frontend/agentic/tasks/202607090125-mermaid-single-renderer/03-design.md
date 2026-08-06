# 03 方案设计：mermaid 渲染单入口收敛（根治全站污染）

- Task ID: `202607090125-mermaid-single-renderer`
- 分支/worktree: `fix/mermaid-single-renderer`（基于 `main` @ 7b61ecf）
- 级别: A（多文件重构 + 前端用户路径）
- 来源: `mermaid-污染根因与标准方案-20260709.md`（含根因运行时取证 + codex 对 mermaid 11.13 源码的评审收紧）

本设计由组长（Claude）给定并已与 codex 讨论收紧，codex 按此实施；实施前补 `01/02`（精简，复述根因与现状），实施后补 `04/05/commands`。

## 根因（一句话）

mermaid 渲染每张图会往 `document.body` 直下挂临时容器 `div#d{id}` 测量；图源语法错时，mermaid 画完「Syntax error」爆炸图后、在 `removeTempElements()` 之前就抛错，临时容器**永久残留在 body**；这些节点在 React 根之外，SPA 客户端导航永不清除 → 全站污染。运行时实测：`/diagram-sets` 渲染后 body 有 10 个孤儿 `div#dmermaid-N`，导航到 `/tack` 后仍是这 10 个。

## 总护栏（硬约束）

- **走根本解**：让「泄漏」在结构上不可能，不做「事后扫 body 孤儿」这种 band-aid。
- **不碰后端、不碰 docker、不 push**（组长统一 review + 部署）。
- 保留现有 `sanitizeSvg`（DOMPurify）安全线；渲染类 DOM id 全局唯一。
- `npm run typecheck` + `npm run test` + `npm run build` 必须通过。

## 目标形态：唯一 mermaid 渲染 Module

新建 `src/lib/mermaid/render.ts` 作为**全站 mermaid 渲染的唯一入口**。三个消费点全部改走它；删除 `src/lib/mermaid/safe-render.ts`（band-aid）及其测试。

### 导出接口

```ts
export type MermaidTheme = 'light' | 'dark'

export type MermaidRenderResult =
  | { ok: true; svg: string }        // svg 已过 sanitizeSvg
  | { ok: false; error: string }

// 渲染:source 进,Result 出。永不泄漏 body 孤儿,永不返回爆炸图,永不 throw。
export async function renderMermaid(
  source: string,
  opts?: { theme?: MermaidTheme },
): Promise<MermaidRenderResult>

// 仅供编辑器做语法校验(不渲染、不碰渲染容器)。
export async function validateMermaid(source: string): Promise<{ ok: boolean; error?: string }>
```

### 五条实现要求（均已与 codex 对齐）

1. **模块内串行队列（关键）**：`initialize(按 configKey) → render → finally 清理` 三步作为一个临界区串行执行（promise-chain 互斥锁 `queue = queue.then(...)`）。原因：mermaid 只串行自己的 `render()`，不串行外部的 `initialize()`/config mutation；图表页 188 张并发渲染 + 不同 theme 交错 init 会竞态。**所有 renderMermaid 调用都排进同一条队列。**

2. **懒 init + configKey 缓存**：`initialize({ startOnLoad:false, securityLevel:'strict', suppressErrorRendering:true, theme, fontFamily:'inherit' })`。按 `configKey = theme` 缓存，仅 configKey 变化才 re-init。`suppressErrorRendering:true` 让 mermaid 出错时安静抛错、不画爆炸图（mermaid 11.13 原生开关）。

3. **自持容器 + finally 多 id 清理**：
   - 每次渲染 `const host = document.createElement('div')`，屏外样式（`position:fixed;left:-99999px;top:0;width:0;height:0;overflow:hidden`），`document.body.appendChild(host)`。
   - `const id = 'cs-mmd-' + (++seq)`（保留全局单调序列防跨实例 id 碰撞）。
   - `await mermaid.render(id, source, host)`（**第三参 container**，主 `d{id}` 挂进 host 不挂 body）。
   - `finally`：`host.remove()`；再兜底删 `document.getElementById('d'+id)`、`getElementById('i'+id)`、`getElementById(id)`（不同图型/版本行为差异）；对已知 mermaid body helper 残留做保守清理（见下）。
   - **不强制 parse-first**（codex 收紧）：`render()` 内部已 parse，额外 parse-first 只带来双解析 + 双 config mutation + 竞态。`validateMermaid` 才用 `parse()`。

4. **body 孤儿哨兵（开发期回归防线）**：每次 render 的 finally 之后，`process.env.NODE_ENV !== 'production'` 时断言/`console.warn`「body 下不应再有 mermaid 临时节点」——扫 `document.body` 直系子节点里 id 形如 `d?cs-mmd-*` 或 `aria-roledescription=error` 的 svg，命中即告警（帮助将来某图型回潮时立刻暴露，而不是又污染全站）。生产不跑此扫描。

5. **返回值**：成功 `{ ok:true, svg: sanitizeSvg(svg) }`；`mermaid.render`/`parse` 抛错时 catch 成 `{ ok:false, error: normalize(e) }`，**renderMermaid 自身不 throw**。theme 由调用方传入（module 不监听 DOM class；已渲染的 SVG 不会自动换主题，换主题靠调用方 re-render）。

### 已知 mermaid body helper 的保守清理（codex 提示）

mermaid 内部除主容器外，还可能在 body 留下测量用临时 `svg`、Cytoscape 的 `div#cy` 等。finally 里在删 host 后，扫一遍 `document.body` 直系子节点，删除明显属于本次渲染的 mermaid 临时残留（按 id 前缀 / `aria-roledescription="error"` 判定）。**只删本模块可识别的 mermaid 临时节点，绝不误删业务 DOM。** 这是「让漏不出去」的兜底，不是「定时扫全站」的 band-aid。

## 收敛动作（三消费点改走新 module）

1. **`src/components/graph-renderer/index.tsx`**（泄漏源）：
   - 删 `getMermaid` / `renderMermaid` / `mermaidReady` / `mermaidIdSeq` 及本地 `mermaid.initialize`。
   - `case 'mermaid'`：`const r = await renderMermaid(src, { theme })`；`r.ok` 时 `setSvg(r.svg)`（注意：新 module 已 sanitize，避免二次 sanitize 或按现有风格统一在一处 sanitize——保持只 sanitize 一次），`!r.ok` 时走现有错误分支（ErrorBoundary / 「Diagram preview unavailable」卡片级兜底**保留**）。
   - theme：graph-renderer 现在 init 用 `theme:'neutral'`；改为按宿主亮暗传 `themeKey`（读 `document.documentElement.classList.contains('dark')`，或沿用组件已有的主题来源）。

2. **`src/components/studio/editors/MermaidPreview.tsx`**：
   - 删本地 `mermaid.initialize` + 半吊子 `getElementById(id)?.remove()` 清理 + 直接 import mermaid。
   - 改为 `const r = await renderMermaid(source.trim() || 'graph TD\n  empty[ ]', { theme })`；`r.ok` → `setSvg(r.svg)`（不再自己 sanitize，module 已做）、`setErr('')`；`!r.ok` → `setErr(r.error)`，保持现有「Mermaid parse error」文本展示。theme 沿用其现有 dark 判定传入。

3. **`src/app/(dashboard)/workbench/draw/lib/engines/mermaid.ts`**：
   - 删本地 `mermaid.initialize` + `renderMermaidSafely`。
   - 改为 `const r = await renderMermaid(source, { theme })`；`r.ok` 返回 `r.svg`（已 sanitize），`!r.ok` 抛出/返回引擎约定的错误（沿用该 adapter 现有错误契约，不改变其对外行为）。

4. **删除** `src/lib/mermaid/safe-render.ts` 与 `src/lib/mermaid/safe-render.test.ts`（其 parse+render 语义并入新 module；错误 svg 后检不再需要——已从源头阻断）。全仓 grep 确认无其它引用 `renderMermaidSafely` / `safe-render`。

## 测试（新增 `src/lib/mermaid/render.test.ts`）

- 合法 source → `{ ok:true }` 且 svg 非空、含 `<svg`。
- 非法 source（如 `graph TD;\n A -->`）→ `{ ok:false, error 非空 }`，**且渲染后 document.body 无孤儿 mermaid 临时节点**。
- 并发混合图型（flowchart / sequenceDiagram / stateDiagram-v2 各来一条坏的）N 次失败后，body 孤儿仍为 0（验证串行队列 + finally 清理）。
- `validateMermaid`：坏源 `ok:false`，好源 `ok:true`。
- 若 jsdom 下 mermaid 真实渲染不可跑，则对 module 的**队列/清理/configKey 缓存逻辑**用可注入的 mermaid mock 测（render 抛错时 finally 仍删 host + 多 id），并在 04 说明 jsdom 限制；真实渲染留给组长的浏览器级验收。

## 验证（04 记录）

- `npm run typecheck` / `npm run test` / `npm run build` 全过。
- grep 确认全仓 mermaid `initialize`/`import('mermaid')`/`renderMermaidSafely` 只剩新 module 一处。
- 组长会做浏览器级验收（复跑污染探针到 body 孤儿=0，正常图不回归，兜底保留）——本任务实施方无需碰 docker。

## 回滚

- 新 module additive；三消费点改动可逐个回滚。但旧路径本身是泄漏源，不建议回退。

## 交付

- commit（`feat(mermaid): 收敛为单入口渲染 module 根治全站污染` 或分 2-3 个），正文华文，`task: 202607090125-mermaid-single-renderer` footer。补 04/05/commands。**不 push**。
