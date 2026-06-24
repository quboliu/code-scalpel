# 02 现状分析

## 文档信息

- Task ID: 202605301001-workbench-doc-stage0-matrix
- 日期: 2026-05-30

## 权威输入

- GitHub Issue #30：`PRD：Workbench Doc 跨项目创作工作台`，当前 `OPEN`，标签 `ready-for-agent`，issue body 与本地 PRD 一致。
- 本地 PRD：`agentic/tasks/202605300255-workbench-doc-prd/prd.md`。
- 当前实现任务摘要：`202605300300`、`202605300323`、`202605300347`、`202605300404`、`202605300421`、`202605300428`、`202605300600`、`202605300952`。
- 当前代码搜索证据：`pkg/api/doccreation`、`internal/models/doc_creation.go`、`internal/bootstrap/seed_skills.go`、`web/app/src/app/(dashboard)/workbench/doc/page.tsx`、`web/app/src/app/(dashboard)/tack/*`、`web/app/src/lib/api.ts`。

## 已有闭环基础

- Doc Creation 数据模型已存在：document template/version、revision、proposal、collaborator、plan。
- `/doc-creation/drafts` 与兼容 `/doc-creation/documents` 已存在。
- `/workbench/doc` 已有三栏创作 UI。
- 项目来源、文档模板、图表模板、proposal、revision、confirm/auto、recover/fork 已有阶段实现。
- Tack skill namespace 已有模型字段、seed、前端 badge/filter。
- 系统 doc creation skills 已 seed 为 doc namespace。

## 关键未完成或弱证据区域

- 当前生成正文仍是 `Doc Creation MVP` stub，不是真实 agent 生成。
- Proposal patch 主要是 preview/metadata，不是 Markdown AST patch 主定位 + diff 兜底。
- Trace 仍是 proposal 元数据展示，不是完整 agent trace events 或跨 namespace 调用链。
- Citation chip、证据卡、脚注/链接引用体系未实现。
- 自动发现项目、联网搜索、网页快照和外部引用校验未实现。
- Space 发布、多项目发布、Doc/Draw 联动、图表资产沉淀未实现。
- 文档模板管理页、模板泛化、敏感内容移除、preset 未实现。
- `document_collaborators` 只是模型预留，协作者 UI/权限服务未完成。
- `creation-drafts` collection 已创建，但当前搜索显示 Doc Collections 删除接口没有保护该 slug。
- `202605300952` 版本查看/对比代码已写，但未运行验证。

## 结论

Workbench Doc 当前处于“强 MVP + 多个后置地基”状态，不能视为 PRD 完成。后续应按阶段推进：先标准化 MVP 与验证，再接入真实 agent，再补 proposal/trace/citation，再做发布/联动/资产化/协作，最后做全量回归和 Issue 闭环。
