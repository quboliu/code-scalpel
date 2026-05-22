# 现状分析

## 文档信息

- Task ID: 202605221354-remove-duplicate-quick-nav
- 日期: 2026-05-22

## 当前功能实现位置

- 概览页快速导航：`web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 项目内顶部 tabs：`web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`

## 关键代码路径

### 概览页 Quick Navigation

`page.tsx` 中：

- `QuickLink` 组件定义在文件顶部附近。
- “Quick Navigation / 快速导航” 区块位于统计卡片之后、Profile Card 之前。
- 区块包含 5 个入口：
  - `/graph`
  - `/files`
  - `/space`
  - `/qa`
  - `/profile`

### 顶部 tabs

`layout.tsx` 中 `tabs` 数组包含 7 个入口：

- Overview
- Graph
- Files
- Space
- Q&A
- Agent
- Profiling

## 数据流/调用链

1. 进入 `/codesets/:id`。
2. `CodesetDetailLayout` 先渲染顶部 tabs。
3. `ProjectDetailPage` 渲染概览页内容。
4. 概览页统计卡片下方再次渲染 Quick Navigation，重复展示顶部 tabs 的部分入口。

## 已知问题

- Quick Navigation 是顶部 tabs 的严格子集，没有独立路由或独立语义。
- 同屏重复出现项目内导航，增加认知噪声。
- 该区块还携带 `hasAnalysis` 视觉强调，但用户明确不需要替代性的下一步引导，本任务只删除。

## 相关模块、接口、配置、表结构

- 仅前端组件层变更。
- 不涉及后端接口、配置、数据库。

## 可能受影响上下游

- 概览页视觉布局。
- `page.tsx` import 清理。
- i18n 中可能存在不再使用的 `projectOverview.graphView`、`projectOverview.fileBrowser` 等文案；本任务不强制清理 i18n 死键，避免扩大范围。
