# 01 需求分析 — 下线 Studio 工作台

## 文档信息

- Task ID: 202605192257-retire-studio-workbench
- 任务级别: A 级（多文件前端改动：删除一个路由页 + 移除入口 + 链接修正）
- 日期: 2026-05-19
- 前置任务: 202605191058（templates → diagram-sets 迁移 + paper 卡上线 + 症状级验证闭环）

## 需求背景

任务 202605191058 已把 Studio 工作台的「挑模板生成」能力等价迁移到 Agent 卡组的
`paper` 卡。Studio 工作台页（`studio/page.tsx`）与 paper 卡功能完全重叠，属冗余入口。
该任务的 05-delivery 已把「Studio 工作台彻底下线」列为后续独立任务。

## 目标与非目标

### 目标

1. 下线 Studio 工作台页 `studio/page.tsx`，用户不再能进入该冗余入口
2. 移除所有指向 Studio 工作台的导航入口
3. 不破坏 paper 卡 / agent 流程对产物详情页的依赖

### 非目标

- 不重构 `studio/runs/[runId]` 与 `studio/artifacts/[artifactId]` 详情页的 URL 路径
  （agent 流程依赖它们，路径迁移是更大范围的独立任务）
- 不删除 `pkg/api/template` 等后端包（属 M7 任务）
- 不重命名 `StudioTopNav` 等组件名

## 输入输出

- 输入：现有 web 前端路由结构
- 输出：移除 Studio 工作台页与入口后的前端；产物详情页保持可达

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx`（删除）
- `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`（移除导航 tab）
- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`（移除 overview QuickLink）
- `web/app/src/app/(dashboard)/tasks/generation/page.tsx`（链接修正）
- `web/app/src/app/(dashboard)/codesets/[id]/studio/runs/[runId]/page.tsx`（backHref 修正）
- `web/app/src/app/(dashboard)/codesets/[id]/studio/artifacts/[artifactId]/page.tsx`（backHref 修正）
- `web/app/src/lib/i18n.tsx`（清理死键）

## 约束条件

- `studio/runs` 与 `studio/artifacts` 详情页必须保持可达（agent/paper 流程查看产物的必经页）
- `studio/_components.tsx` 被 runs/artifacts 页共用，不得删除
- 改动后 `docker compose build frontend` 必须通过

## 风险点

- 删除 `studio/page.tsx` 后，runs/artifacts 页的 `backHref` 仍指向 `/studio` 会 404
- 删除导航 tab 后 `Sparkles` 图标导入变成死导入，TS 严格模式可能编译失败

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | `studio/page.tsx` 已删除，`/codesets/<id>/studio` 不再有工作台页 |
| AC2 | codeset 顶部导航不再有 Studio tab |
| AC3 | codeset overview 页不再有 Studio QuickLink |
| AC4 | `studio/runs` 与 `studio/artifacts` 详情页仍可达，agent 流程查看产物不受影响 |
| AC5 | runs/artifacts 页的「返回」按钮指向有效页面（不 404） |
| AC6 | `docker compose build frontend` 通过 |
