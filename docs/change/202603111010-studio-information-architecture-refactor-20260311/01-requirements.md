# 202603111010-studio-information-architecture-refactor-20260311 需求分析

## 需求背景

当前 Studio 工作台虽然功能完整，但页面信息架构较差。输入编排、最近运行、执行步骤、artifact 列表、artifact 详情、report、feedback、revision、lineage 被堆叠在同一页面中，导致页面过长、层级不清、操作节奏不自然。

## 目标

- 将 Studio 从单一长页面重构为多级页面结构
- 降低首屏信息密度，明确“发起任务”“看执行过程”“看产物与修订”的层级
- 保留现有核心能力：
  - 创建 run
  - 浏览最近 runs
  - 浏览 artifacts
  - 查看 content / report / feedback / revision / lineage
- 保持现有 API 不变

## 非目标

- 不重做后端接口
- 不引入新的设计系统
- 不在本次重构中扩展新的工作台业务能力

## 输入输出

### 输入

- 当前 `/projects/[id]/studio` 页面实现
- 已有 generation / artifact / lineage / report / feedback API
- 已沉淀的浏览器 smoke 基线

### 输出

- 更清晰的 Studio 页面层级
- 新的 run 详情页
- 新的 artifact 详情页
- 更新后的 smoke 与验证文档

## 影响范围

- `web/app/src/app/(dashboard)/projects/[id]/studio/**`
- `web/app/src/lib/i18n.tsx`
- Studio 浏览器 smoke 脚本

## 约束条件

- 先分析、后设计、再实施
- 所有落盘文档使用中文
- 维持当前 API 契约和主链路功能
- 页面需兼顾桌面和移动端基本可用

## 风险点

- 前端路由拆分后，状态切换逻辑可能出现遗漏
- smoke 脚本断言需要同步更新
- i18n 文案新增过多时，容易遗漏双语键

## 验收标准

- `/studio` 首屏明显更短、更聚焦
- 新增 run 详情页，能查看单次执行状态与 workflow
- 新增 artifact 详情页，能查看 content / report / activity / lineage
- 现有创建 run、反馈、修订、下载功能仍可用
- `npm --prefix web/app run build` 通过
- `npm --prefix web/app run smoke:studio` 通过
