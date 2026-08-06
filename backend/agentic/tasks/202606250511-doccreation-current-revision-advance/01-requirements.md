# 01 需求分析

## 文档信息

- Task ID: 202606250511-doccreation-current-revision-advance
- 需求标题: 收拢 Document 当前 Revision 推进逻辑
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Module Depth、Locality 与可测性

## 1. 需求背景

### 1.1 业务背景

Document 是文档创作的持久实体，Revision 是 Document markdown 内容在某时刻的不可变快照。手动编辑、DLP 脱敏、Restore、Fork、Proposal apply 等路径都会创建 Revision，并把 Document 的 `current_revision_id` 推进到新 Revision。

### 1.2 触发原因

上一轮已经把 Revision 默认字段收拢到 `documentRevisionWithDefaults`，但“创建 Revision + 更新 Document 当前指针”的行为仍分散在多个 caller 中。

### 1.3 当前痛点

- caller 需要同时记住 Revision 默认字段、`ParentRevisionID` 快照、`tx.Create` 顺序、Document 内容字段更新、`current_revision_id` 更新。
- `current_revision_id` 的持久化与内存对象同步由各 caller 自己处理，Interface 过宽，Implementation 知识泄漏。
- 新增写入路径时容易漏掉 parent 快照或 current pointer 更新。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，集中处理“创建 Revision 并推进为当前 Revision”的原子行为。
- 保持现有外部 Interface、数据库结构和用户行为不变。
- 让 caller 只描述“下一份 Revision 的业务差异”和“Document 需要同步的字段”。
- 增强测试覆盖，证明当前 Revision 指针和 parent 快照不变量仍成立。

### 2.2 非目标

- 不重构 Proposal patch 计算逻辑。
- 不调整 DLP 扫描/脱敏策略。
- 不改 Document / Revision 表结构。
- 不处理前端 lint、依赖漏洞或 Node engine 告警。
- 不改变 `/workbench/doc`、`/doc-collections` 等页面行为。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 Document Revision 推进逻辑集中在一个 Module，以便新增写入路径时不用重复理解 `current_revision_id` 更新顺序。
2. 作为维护者，我希望 parent Revision 使用写入前快照，以便避免指针别名导致历史链路被污染。
3. 作为产品使用者，我希望手动编辑、DLP 脱敏、Restore、Fork、Proposal apply 行为保持不变，以便重构不影响文档创作体验。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 无新增输入。
- 系统输入: 现有 Document / Revision 写入路径和相关测试。
- 依赖输入: GORM transaction、`models.Document`、`models.DocumentRevision`。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Revision 行与 Document `current_revision_id` 行为保持不变。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation` 中 Document 创建、编辑、Restore、Fork、DLP apply、Proposal apply。
- 包内 Revision helper。

### 5.2 涉及 Interface

- 不改变 HTTP/API/DTO Interface。
- 新增或调整包内私有 Interface。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 继续写入 `documents.current_revision_id` 与 `document_revisions`。

### 5.5 涉及部署/运维

- 代码合并后需重建核心运行栈并做浏览器冒烟，避免只靠单测判断功能正常。

## 6. 约束条件

- 技术约束: 不引入新的 Adapter 或公共 seam；当前只有一个 GORM Adapter，新增 seam 没有必要。
- 时间约束: 单切片完成并闭环验证。
- 兼容性约束: 现有测试应继续通过，外部调用方式不变。
- 安全/权限约束: 不触碰鉴权逻辑。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| helper 更新 Document 字段不完整 | 返回对象或持久化状态不一致 | 中 | 保留必要 refetch，并用测试检查 stored doc |
| parent 快照被覆盖 | Revision 历史链错误 | 中 | helper 内统一在写入前取 `currentRevisionIDSnapshot`，测试覆盖 |
| map 更新字段被 caller 复用污染 | 隐式副作用 | 低 | helper 内复制 updates map 后再补 `current_revision_id` |
| 重部署范围过大触发已知 worker 构建问题 | 验证被无关问题阻塞 | 中 | 只重建浏览器路径核心服务，记录未处理告警 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Revision 推进逻辑集中 | 生产路径不再手写 `tx.Create(revision)` 后再手写 `current_revision_id` 更新 | 1 |
| AC-2 | parent 快照保持正确 | 手动编辑、Restore、DLP、Proposal apply 测试继续证明 parent 指向写入前 Revision | 2 |
| AC-3 | 行为保持 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |
| AC-4 | 运行栈可用 | 核心服务重建后 API health、前端 HTTP、浏览器冒烟通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按已同意的持续重构目标推进。
- 是否存在阻塞: 无。
