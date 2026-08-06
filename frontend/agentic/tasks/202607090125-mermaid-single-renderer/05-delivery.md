# 交付

## 变更摘要

- 新增 `src/lib/mermaid/render.ts` 作为全站唯一 Mermaid 渲染入口：
  - 模块内 promise 队列串行 `initialize -> render -> cleanup`。
  - `suppressErrorRendering:true`。
  - 每次渲染自持屏外 host，并把 host 作为 `mermaid.render(id, source, host)` 第三参。
  - 全局唯一 `cs-mmd-*` 渲染 id。
  - `finally` 清理 host、`#d{id}`、`#i{id}`、`#id`，并保留开发期 body 孤儿哨兵。
  - 成功返回已 `sanitizeSvg` 的 SVG；失败返回 Result，不 throw。
  - `validateMermaid` 才调用 `parse`，render 路径不 parse-first。
- 三个消费点全部改走新入口：
  - `src/components/graph-renderer/index.tsx`
  - `src/components/studio/editors/MermaidPreview.tsx`
  - `src/app/(dashboard)/workbench/draw/lib/engines/mermaid.ts`
- 删除旧 `src/lib/mermaid/safe-render.ts` 与测试。
- Mermaid 路径只在新入口 sanitize 一次；GraphRenderer / Workbench 外层对 Mermaid 结果不再二次 sanitize。
- GraphRenderer 卡片级 `Diagram preview unavailable.` 兜底保留。

## 兼容说明

- Mermaid light theme 传入新入口后映射为 Mermaid 的 `default` theme；dark 映射为 `dark`。
- Workbench Mermaid adapter 仍对外保持 render 失败 throw 的契约，由外层 PreviewPanel 展示错误。
- Workbench PreviewPanel 仍会 normalize Mermaid SVG 的尺寸属性，但不再对 Mermaid SVG 二次 sanitize。

## 给组长的浏览器验收指引

1. 启动前端，使用组长当前标准后端环境即可；本任务未改后端 / Docker。
2. 打开浏览器 Console，准备污染探针：

```js
function mermaidBodyOrphans() {
  return [...document.body.children]
    .filter((el) =>
      /^(?:d|i)?(?:cs-mmd|mermaid)-/.test(el.id) ||
      el.matches('svg[aria-roledescription="error"]')
    )
    .map((el) => `${el.tagName.toLowerCase()}#${el.id}`)
}
```

3. 进入 `/diagram-sets`，等待 Mermaid 卡片预览完成；运行 `mermaidBodyOrphans()`，期望 `[]`。
4. 导航到 `/tack` 或其它非图表页面，再运行 `mermaidBodyOrphans()`，期望仍为 `[]`。
5. 进入 `/workbench/draw`，选择 Mermaid，引入坏源：

```mermaid
graph TD;
  A -->
```

等待预览报错后运行 `mermaidBodyOrphans()`，期望 `[]`；再改回合法源 `graph TD\n  A --> B`，确认正常 SVG 可渲染。
6. 抽查 GraphRenderer 卡片/Markdown Mermaid 预览：坏图只显示卡片级 `Diagram preview unavailable.` 或对应编辑器错误，不出现 Mermaid 自带错误爆炸 SVG，不把 `mermaid version ...` 注入页面主体。

## 状态

- `typecheck` / `test` / `build` 已通过。
- 本会话无法创建本地 commit：`git add` 需要写入真实 `.git/worktrees/fix-mermaid-single-renderer/index.lock`，该路径位于当前可写 workspace 外且为只读。
- 未 push。
