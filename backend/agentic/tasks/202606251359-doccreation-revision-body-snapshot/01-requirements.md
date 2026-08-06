# 01 需求分析

## 文档信息

- Task ID: 202606251359-doccreation-revision-body-snapshot
- 需求标题: 收拢 Revision body 快照与 Document 更新规则
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续 doccreation 重构

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的 Document 以 markdown 为内容真源。每次正文变化都需要写入新的 Revision，同时更新 Document 当前 markdown、content 和 word_count。

### 1.2 触发原因

上一切片收拢了 Proposal Revision context metadata。继续检查 `createCurrentRevisionWithDB` 调用方后发现，多个调用点仍重复手写 `MarkdownSnapshot`、`ContentSnapshot` 与 Document `markdown` / `content` / `word_count` 更新 map。

### 1.3 当前痛点

- Revision 快照字段和 Document 当前正文更新是同一个概念的两种落库形态，但当前分散在多个调用方。
- 调用方需要记住正文变更时必须同步更新 `word_count`。
- DLP 这类 markdown-only 路径需要保留 content snapshot 但不更新 content 字段，规则隐含在调用方。

## 2. 目标与非目标

### 2.1 目标

- 新增包内私有 `documentRevisionBody` Module，集中表达 Revision body 快照与 Document body update。
- 让 Proposal apply、restore、manual edit、DLP apply 等调用方复用同一套正文更新规则。
- 保持 Document / Revision 数据、HTTP Interface、DTO、数据库 schema 不变。
- 保持 DLP markdown-only 路径不写 Document `content` 字段的行为。

### 2.2 非目标

- 不改变 `createCurrentRevisionWithDB` 的事务语义。
- 不重写 Document 创建、恢复、分叉或 DLP 流程。
- 不改变 Proposal apply lifecycle。
- 不处理 npm audit、Node engine warning 或前端代码。
- 不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端仓库或清仓式 Git 清理命令。

## 3. 用户故事

1. 作为维护者，我希望 Revision 快照与 Document 当前正文更新规则集中，避免新增正文写入路径时漏掉 word_count。
2. 作为 Document 作者，我希望手动编辑、接受 Proposal、恢复 Revision 和 DLP 脱敏后的正文与 Revision 快照保持一致。
3. 作为审计者，我希望 markdown-only 路径仍能保留正确 Revision content snapshot，同时不引入额外 content 写入。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 持续推进 doccreation 重构。
- 系统输入: `createCurrentRevisionWithDB` 调用点、Document/Revision/DLP/Proposal tests。
- 依赖输入: markdown、content、Document 当前状态、Revision metadata。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Document `markdown`、`content`、`word_count` 与 Revision `markdown_snapshot` / `content_snapshot` 行为保持。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- Document Revision write
- Document manual edit
- Proposal Revision write
- Revision restore/fork
- DLP redaction apply

### 5.2 涉及 Interface

- 包内私有 Interface 调整。
- 无外部 HTTP Interface 变化。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 变更。

### 5.5 涉及部署/运维

- 仅需后端构建、测试和运行态健康检查。

## 6. 约束条件

- 技术约束: 不引入跨包 Adapter；只收拢包内真实重复规则。
- 行为约束: DLP markdown-only apply 不新增 content update。
- 范围约束: 本轮不重构 `createCurrentRevisionWithDB` 本体事务语义。
- 安全约束: 不新增权限读取路径。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| word_count 计算路径变化 | Document 列表展示错误 | 低 | 单测覆盖 body update |
| DLP 误写 content | content JSONB 行为变化 | 低 | markdown-only 单测覆盖不含 content update |
| restore/proposal 快照不一致 | Revision 历史错误 | 低 | 运行现有 Proposal / Revision tests |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | body 规则集中 | 主要正文变更路径复用 `documentRevisionBody` | 1 |
| AC-2 | 行为保持 | Document、Proposal、Revision、DLP 相关测试通过 | 2,3 |
| AC-3 | 回归验证 | doccreation、相关后端测试、server 编译、运行态 health 和浏览器冒烟通过 | 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
