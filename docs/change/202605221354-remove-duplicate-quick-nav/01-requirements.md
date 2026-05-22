# 需求分析

## 文档信息

- Task ID: 202605221354-remove-duplicate-quick-nav
- 日期: 2026-05-22
- 任务分级: A 级

## 需求背景

项目详情页 `/codesets/:id` 的概览页中存在 “Quick Navigation / 快速导航” 区块。该区块包含 Graph、Files、Space、Q&A、Profiling 五个入口，而这些入口已经全部存在于项目内顶部 tabs 中。用户确认同意删除重复入口，并明确表示不需要新增“下一步引导”。

## 目标

- 删除概览页内的重复 “Quick Navigation / 快速导航” 区块。
- 删除仅服务该区块的 `QuickLink` 组件。
- 清理不再使用的图标 import。
- 保留顶部 tabs 作为唯一项目级主导航。

## 非目标

- 不新增“下一步引导”。
- 不修改顶部 tabs 结构、文案、路由和 active 逻辑。
- 不新增后端接口或路由。
- 不调整 Profile Card、Timeline、统计卡片等其它概览内容。

## 输入输出

- 输入：用户明确选择“删除，同意；下一步引导没必要”。
- 输出：概览页不再出现重复快速导航区块，顶部项目 tabs 保持可用。

## 影响范围

- 主要文件：`web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 文档目录：`docs/change/202605221354-remove-duplicate-quick-nav/`

## 约束条件

- 代码实施按用户要求委托给 subagent 的 spark 模型。
- 实施前必须先产出需求、现状、设计文档。
- 不混入当前工作区中与本任务无关的未跟踪目录。

## 风险点

- 删除 Quick Navigation 后，如果未清理 import，可能导致 lint/TypeScript 构建失败。
- 删除区块后概览页垂直间距需要保持自然，不应出现异常空白。
- 不应误删 Profile Card 中继续使用的 `Library`、`Link` 等符号。

## 验收标准

- `/codesets/:id` 概览页不再显示 “Quick Navigation / 快速导航”。
- 顶部 tabs 仍显示 Overview、Graph、Files、Space、Q&A、Agent、Profiling。
- Graph、Files、Space、Q&A、Profiling 仍可从顶部 tabs 进入。
- `npm run build` 通过。
- 浏览器验证目标页面没有布局异常。
