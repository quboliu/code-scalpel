# Code Scalpel 代码导读

面向新加入者的全项目代码导读，目标是让你**通过这几篇文档掌握项目的方方面面**：从用户能看到的页面，一路读到底层的多语言代码分析引擎。

## 这是什么项目（一句话）

Code Scalpel 是一个**面向工程师的多模块工作台**：以「代码语义分析 + 知识图谱」为底座（上传代码 ZIP → 多语言 Worker 解析 → 统一 IR → Neo4j 图谱），向上长出文档协同创作、六引擎图表创作、Skill / Agent 编排、任务观测等能力，对外是一个统一的「读代码、写文档、做图、跑 AI 流程」平台。

- 用户界面统一叫 **codeset**；后端 API 出于历史兼容仍叫 **project**——两者指同一对象。
- 当前版本 **v1.0**。本地容器操作必须从 monorepo 根通过 `scripts/compose.sh`，由路径门禁审计最终 Compose 拓扑；服务数量以当前 `docker compose config` 解析结果为准，不在导读中固化。

## 导读分两篇

先读 [repo-map.md](repo-map.md) 判断仓库顶层目录语义，再按前端/后端方向进入代码导读。

| 篇 | 文件 | 覆盖 |
| --- | --- | --- |
| **前端篇** | [前端篇.md](前端篇.md) | Next.js 14 单 SPA：工程底座、路由/页面全图、状态管理、API 客户端、共享组件（Composer / Cody / 图渲染 / 文档编辑）、设计系统、数据流模式 |
| **后端篇** | [后端篇.md](后端篇.md) | Go 多服务：服务入口、数据模型、**代码分析主流水线**、队列与并发、HTTP API 全图、统一 Agent Harness、RAG 混合检索、生成服务与 LLM 接入、存储与领域包 |

## 配套必读

- [monorepo README](../../../README.zh-CN.md)：全产品模块速览 + Quickstart + 部署
- [后端 README](../../README.md)：后端模块、API、CLI 与本地开发
- [根 CONTEXT-MAP](../../../CONTEXT-MAP.md)：领域文档导航（先读）
- [共享 CONTEXT](../../../CONTEXT.md) + [后端 CONTEXT](../../CONTEXT.md)：canonical 共享术语与后端补充语义
- [../../CLAUDE.md](../../CLAUDE.md)：工程纪律主索引（工作流、Git、调试规矩）
- [repo-map.md](repo-map.md)：顶层目录职责、产品 skill 与 dev-time agent 资产边界、本地生成物边界
- [../access-pages.md](../access-pages.md)：完整页面/控制台/端口清单
- [../adr/](../adr/)：架构决策记录；按 registry 与当前任务主题定向阅读

## 建议阅读顺序

1. 先读本页 + 根 `CONTEXT-MAP.md` + 共享/后端 context 建立术语心智
2. 想做前端 → 前端篇；想做后端/分析引擎 → 后端篇（两篇相互独立，可单独读）
3. 每篇末尾都有「建议阅读路线」，按图索骥进代码
