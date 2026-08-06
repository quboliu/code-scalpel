# 现状

## 已确认事实

- `src/components/graph-renderer/index.tsx` 自行动态 `import('mermaid')`、`mermaid.initialize`，再通过 `renderMermaidSafely` 渲染。该组件用于 Markdown / 卡片预览等高频路径，是 body 污染的主要入口。
- `src/components/studio/editors/MermaidPreview.tsx` 每次渲染自行 import / initialize Mermaid，并只尝试删除 `#id`、`#d{id}`，未持有 Mermaid 第三参 container。
- `src/app/(dashboard)/workbench/draw/lib/engines/mermaid.ts` 维护本地 `mermaidInitialized`，调用旧 `renderMermaidSafely` 并额外 sanitize。
- `src/lib/mermaid/safe-render.ts` 以 `parse -> render -> 检查错误 SVG` 为核心，不能阻止 Mermaid 在失败路径里先污染 body。
- Mermaid 渲染配置是全局状态；多个调用点并发 initialize / render 时，不同 theme 和配置可能互相覆盖。

## 风险

- 只在消费点补 `getElementById(...).remove()` 会漏掉 Mermaid 内部的 `d{id}` / `i{id}` / body helper 差异，且无法覆盖并发初始化竞态。
- 继续 parse-first 会增加双解析和额外全局配置变动，不是根因解。
- 如果新入口返回 throw 而不是 Result，现有卡片级兜底容易被错误边界或调用方行为改变。
- 如果 Mermaid SVG 在新入口外继续 sanitize，容易出现 Mermaid 路径二次 sanitize，破坏“安全线只保留一次”的约束。

## 结论

本轮应把 Mermaid 全局副作用集中在 `src/lib/mermaid/render.ts`：单队列、单初始化策略、单屏外 host、单清理策略、单 sanitize 出口。三个消费点只消费 Result，不再直接接触 Mermaid 包。
