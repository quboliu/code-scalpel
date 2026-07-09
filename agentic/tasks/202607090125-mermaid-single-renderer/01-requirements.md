# 需求

## 任务

收敛全站 Mermaid 渲染为单一入口，根治 Mermaid 语法错误时在 `document.body` 留下临时 DOM 的污染问题。

## 背景

Mermaid 11.13 在渲染失败路径中可能先向 body 挂载临时测量节点并绘制错误 SVG，再在内部清理前抛错。当前多个前端入口各自 `initialize` / `render`，错误节点落在 React 根之外，SPA 导航不会清除，导致从图表页面污染到全站。

## 范围

- 新增 `src/lib/mermaid/render.ts` 作为唯一 Mermaid 渲染入口。
- 模块内串行 `initialize -> render -> cleanup`，避免并发渲染与 theme 初始化互相踩全局配置。
- 使用 Mermaid `suppressErrorRendering:true`，并使用自持屏外 host 承接 Mermaid 临时 DOM。
- `finally` 清理 host、`#d{id}`、`#i{id}`、`#id`，并保留开发期 body 孤儿哨兵。
- `renderMermaid` 返回 Result，不向调用方 throw；`validateMermaid` 才使用 `parse`。
- 迁移 `graph-renderer/index.tsx`、`studio/editors/MermaidPreview.tsx`、`workbench/draw/lib/engines/mermaid.ts`。
- 删除旧 `safe-render.ts` 及其测试。

## 非目标

- 不改后端、Docker 或服务端渲染路径。
- 不做全站定时扫 body 的事后补丁。
- 不改变 GraphRenderer 卡片级 `Diagram preview unavailable.` 兜底。
- 不 push。

## 验收

- `npm run typecheck` 通过。
- `npm run test` 通过。
- `npm run build` 通过。
- grep 确认 Mermaid `initialize` / `import('mermaid')` / `renderMermaidSafely` 不再散落在旧消费点。
- 浏览器级验收中，渲染错误 Mermaid 后 `document.body` 不残留 Mermaid 临时孤儿节点，正常图仍可渲染。
