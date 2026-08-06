# 01 需求分析

## 文档信息

- Task ID：`202607120834-improve-codebase-architecture`
- 需求标题：识别可深化的前后端架构 Module
- 日期：2026-07-12
- 分级：S（只读架构分析与 agent 文档配置，不改运行代码）

## 背景与目标

代码库已累积 Studio、Cards Graph、公开 HTTP contract 等多条演进路径。本轮需依据领域词汇、ADR、源码和测试，找出 Interface 过宽、Implementation 知识泄漏、重复 Adapter 逻辑或已失去调用者的浅 Module，并以 deletion test 判断真正值得深化或删除的位置。

目标是产出有源码证据、ADR 状态、Depth、Seam、Adapter、Leverage、Locality 与测试策略的候选清单；同时完成工程技能首次使用所需的前端仓配置。

## 非目标

- 不设计候选的具体 Interface。
- 不实施重构、修复运行缺陷或变更公开 contract。
- 不启动、停止或部署前端 `:3000` 服务。
- 不读取核心前后端目录以外的项目资料。

## 用户故事

1. 作为维护者，我希望看见按风险和回报排序的深化候选，以便选择下一项重构而不先承诺具体设计。
2. 作为后续 agent，我希望能发现领域上下文、Issue tracker 和 triage 标签约定，以便沿用项目语言与工作流。

## 约束与风险

- 只允许读取 `code-scalpel` 与 `code-scalpel`。
- 结论必须来自源码、测试或运行产物；ADR 冲突必须显式标注。
- 当前两个仓库均比 `origin/main` 领先一个既有提交，推送不得夹带未经本任务审阅的提交。
- 本轮发现真实 contract 缺陷，但不得在用户选择候选前顺手修改。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | agent 配置 | `CLAUDE.md`、`CONTEXT-MAP.md` 与三份 `docs/agents` 文档一致且可发现 Studio context |
| AC-2 | 架构候选 | 每项包含源码证据、deletion test、收益、测试面与 ADR 判断 |
| AC-3 | 零运行改动 | 不修改产品源码、公开 contract、数据或部署状态 |
| AC-4 | 可审计 | 所有命令和工具调用落在本任务 `commands.md` |
