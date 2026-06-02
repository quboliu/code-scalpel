# 01 需求分析

task: 202606021900-diagram-sets-show-builtin
级别: S（单文件前端行为调整，可一行回退）

## 背景

资产模型重构后 `/diagram-sets` 图 Tab 改为 owner-scoped「我的图」（`scope=mine`，排除 141 张 builtin 平台示例图），公共浏览迁到 Market。用户两次访问 `/diagram-sets` 找图扑空（admin 自己 0 张图 → 页面空），反馈反直觉。

## 目标

开发测试阶段：让 141 张 builtin 示例图在 **`/diagram-sets` 和 Market 两个地方都可见**（用户明确决定，作为测试用途）。

## 非目标

- 不动 Market（已正常显示 141）。
- 不动后端 scope 语义、不动数据。
- 不做生产级「我的图 vs 平台示例」分组重设计（保持简单，可回退）。

## 用户故事

- 作为开发测试期用户，打开 `/diagram-sets` 能直接看到 141 张示例图（不必跳 Market），同时这些图在 Market 也在。
- 仍可用页面已有的 sourceKind 筛选条（内置 / user / ai）区分来源。

## 影响范围

- 仅前端 `web/app/src/app/(dashboard)/diagram-sets/page.tsx`：图 Tab 的 useDiagramSets scope 由 `'mine'` 改为 default（不传 scope）。

## 约束

- 可一行回退（改回 `scope: 'mine'` 即恢复生产语义）。
- builtin 只读（can_edit=false，已有逻辑保证不能误编辑/发布 builtin）。

## 风险

- 极低。default scope 后端走 applyVisibleScope（builtin OR published OR 我的），只读放大显示，无写风险。

## 验收

- `/diagram-sets` 图 Tab 显示 141（builtin）+ 我的图；Market 仍 141；tsc + puppeteer 0 error；数据 141/45 不变。
