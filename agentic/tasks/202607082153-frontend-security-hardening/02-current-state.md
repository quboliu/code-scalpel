# 02 现状：风险与落点

## 渲染兜底

- 仓库当前没有 `src/app/global-error.tsx`、`src/app/not-found.tsx`、`src/app/(dashboard)/error.tsx`、关键图页 `loading.tsx`。
- 未见通用 React `ErrorBoundary`。
- 图谱主路由动态加载 `ExplorerView`、`MapLibreView`、`CardsGraphPage`，绘图/文档图表渲染依赖 Mermaid、Graphviz、D2、PlantUML、MapLibre、G6、React Flow 等重型客户端运行时。

## SVG 注入

现有裸 SVG 注入点：

- `src/components/studio/editors/MermaidPreview.tsx`
- `src/components/studio/editors/GraphvizPreview.tsx`
- `src/components/studio/editors/ServerRenderPreview.tsx`
- `src/components/graph-renderer/index.tsx`
- `src/app/(dashboard)/workbench/draw/components/PreviewPanel.tsx`

现有 `src/lib/studio/sanitizeSvg.ts` 只导出 `sanitizeDrawioSvg`，生产调用为 0；`dompurify` 被源码 import，但 `package.json` 未显式声明。

## `/api/draw/render`

- `src/app/api/draw/render/route.ts` 当前 POST 无 `readSessionToken` / `validateCsrf`。
- 前端调用点只集中在 draw workbench 的 PlantUML 预览与导出路径。
- 决策：保留入口并补鉴权（方案 B），调用端复用现有 CSRF 头附加能力。

## 卫生清理

- `Dockerfile` runner 阶段未设置非 root `USER`。
- `vitest.config.ts` 有空 `setupFiles: []`；grep 未发现 `@testing-library/jest-dom` matcher/import 使用。
- 死代码候选需逐个 grep 0 引用后删除：`code-ticker-background.tsx`、`home/anatomy/*`、`components/ui/language-toggle.tsx`、`components/workbench/BucketExplorer.tsx`、`TagManagerDialog.tsx`、`DocEditor.tsx`。
