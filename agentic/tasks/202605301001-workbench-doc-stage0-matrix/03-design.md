# 03 方案设计

## 文档信息

- Task ID: 202605301001-workbench-doc-stage0-matrix
- 日期: 2026-05-30

## 状态定义

| 状态 | 含义 |
| --- | --- |
| 已闭环 | 当前代码和历史验证记录足以证明该阶段目标已完成；后续总回归仍需覆盖 |
| 已实现待验证 | 代码已落地，但缺少运行级验证或当前阶段验证 |
| 部分实现 | 有模型、UI 或元数据地基，但未达到 PRD 行为标准 |
| 未实现 | 当前代码未发现对应能力 |
| 后置跟踪 | PRD 明确为 MVP 后置，但用户当前目标要求仍纳入最终闭环计划 |

## 阶段路线

| 阶段 | 主题 | 目标 |
| --- | --- | --- |
| Stage 0 | 总矩阵与阶段控制 | 建立 PRD 闭环矩阵，确定推进顺序 |
| Stage 1 | MVP 标准化与硬化 | 补齐已实现能力的标准行为、保护规则、验证和回归基线 |
| Stage 2 | 真实 Doc Agent 生成 | 替换 deterministic stub，接入 doc namespace agent 和 source evidence |
| Stage 3 | Proposal / Patch 标准化 | Markdown AST patch、文本 diff 兜底、冲突可视化和 section 语义 |
| Stage 4 | Trace / Evidence / Citation | agent trace events、证据卡、citation chip、脚注/链接引用 |
| Stage 5 | Space 发布与多项目分发 | 发布到一个或多个 project Space，保留 provenance 和版本关系 |
| Stage 6 | Doc / Draw 联动与图表资产化 | 内联图表、跳转 Draw 编辑、保存高价值图表为资产 |
| Stage 7 | 模板与 preset 产品化 | 模板管理页、从文档泛化模板、敏感内容清理、creation presets |
| Stage 8 | 协作者与权限边界 | document collaborators 服务/UI、owner-only 到 role-based 的演进 |
| Stage 9 | 总验收与 Issue 闭环 | 全量测试、回归、文档、必要 commit/push、关闭或更新 Issue #30 |

## Stage 1 推荐范围

Stage 1 不做“最小闭环”，而是把已经声称 MVP 的能力补成标准可验收状态：

- 保护 `creation-drafts` collection，禁止通过 Doc Collections 删除系统草稿集合本体。
- 校准 manual-first：无草稿时用户在画布写标题/正文应创建草稿，而不是只能点“新建”。
- 完成 `202605300952` 版本查看/对比的类型检查和浏览器冒烟。
- 补齐 Doc Creation API / UI 的标准回归清单，至少覆盖 PRD 测试决策中的 MVP 项。
- 记录 Stage 1 的验证证据，不能用“代码存在”替代症状级验证。

## 风险控制

- 后续 P 级变更必须单独写风险、回滚、灰度和监控。
- 真实 agent 和联网搜索不能用 stub 冒充；必须在矩阵中保持未完成，直到有运行证据。
- 每个阶段结束时更新本矩阵，而不是只写阶段交付摘要。
