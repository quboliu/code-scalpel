# 01 需求分析 · Files 编辑器高度塌缩修复

## 文档信息

- Task ID: 202605140555-files-editor-height-fix
- 任务分级: S 级（单文件 ~10 行布局修复）
- 日期: 2026-05-14

## 需求摘要

用户反馈：Files 模块（仿 VSCode 编辑器界面）高度非常窄，编辑器只占页面顶部一条，
下方一大片空白（截图见 errors/image.png）。要求分析并修复。

## 根因（现状分析）

`web/app/src/components/layout/immersive-mode.tsx` 的 `ImmersiveLayout`：

```js
const FULL_WIDTH_PATTERNS = ['/files', '/graph-db']
const isFullWidth = FULL_WIDTH_PATTERNS.some((p) => pathname === p || pathname.startsWith(p + '/'))
```

`FULL_WIDTH_PATTERNS` 写的是顶层路由 `/files`，但 Files 页面真实路径是
`/codesets/<id>/files` —— 不以 `/files` 开头 → `isFullWidth = false`。

于是 `<main>` 拿到非全宽类 `mx-auto ... flex-1 min-h-0 overflow-auto`（**不是 `flex flex-col`**）。
`<main>` 不是 flex 容器 → 其子级 codeset layout 的 `flex flex-col flex-1` 中 `flex-1` 失效
（父级非 flex）→ codeset 布局塌缩成内容高度 → 内部 page 的 `flex-1` 连锁失效 → 编辑器塌缩。

`/codesets/<id>/graph` 同理也匹配不到，但本次用户只报告 Files；修复同时覆盖 graph。

## 目标 / 非目标

- 目标：让 `/codesets/<id>/files`、`/codesets/<id>/graph(/...)` 正确进入"全宽 + 撑满视口高度"布局。
- 非目标：不改 codeset layout（其 `isFullContentPage` 用 `includes` 对实际路由功能正常）；不动其他页面。

## 影响范围

- `web/app/src/components/layout/immersive-mode.tsx` 一个文件。
- 受影响页面：Files、Graph（修正为全宽）；graph-db、graph-templates 等行为不变。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Files 编辑器撑满 | Monaco 编辑器高度占视口 ≥ 40%，状态栏贴视口底部 |
| AC-2 | 路径段匹配正确 | `/graph-templates` 不被误判为全宽；`/graph-db/*`、`/codesets/*/graph` 为全宽 |
| AC-3 | 无回归 | tsc 通过；其他路由布局不变 |
