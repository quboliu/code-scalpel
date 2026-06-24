# 05 - 交付总结与闭环

- Task ID: 202605300057-workbench-doc-brainstorm
- 日期：2026-05-30
- 任务类型：纯项目总览与方案头脑风暴（豁免完整五件套，无业务代码改动）

本次目标是先总览 Code Scalpel 项目，再针对 `http://192.168.67.3:3000/workbench/doc` 形成产品、交互、架构和数据流方向。结论：项目当前是 Next.js 前端 + Go/Gin API + PostgreSQL/Neo4j/Redis/MinIO + Worker/Generation Worker/Hocuspocus 的多模块工程工作台；文档相关能力并非空白，已有 `/doc-collections` 的文章库、Markdown 编辑、标签管理、AI 抽取，以及 `/codesets/:id/space` 的项目文件空间、版本链、CAS、协同和 Profile Card。`/workbench/doc` 目前仅是占位页，后续不应另造孤立文档系统，而应作为“文档生产工作台”统一现有 DocumentCollection、Space、Generation、Agent、DiagramSet 能力：面向用户提供文档资产管理、源码上下文绑定、AI 写作/重写/抽取、引用文档与图表插入、版本/任务观测、发布到 Space 或 Doc Collection 的闭环体验。关键决策建议是以 `documents` 做全局知识/文章资产，以 `project_space_items` 做 codeset 绑定工作区资产，以 `generation_runs/artifacts` 做异步生成与版本产物，以 agent/skills 做智能动作层；`workbench/doc` 前端采用全屏三栏或两栏工作台布局，并逐步从“现有能力聚合”走到“项目上下文驱动的文档生成与编辑”。
