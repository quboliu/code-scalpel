# 03 方案设计

## 文档信息

- Task ID: 202606250511-doccreation-current-revision-advance
- 需求标题: 收拢 Document 当前 Revision 推进逻辑
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 把“创建 Revision 并推进 Document 当前指针”做成包内私有 Module。
- Interface 小而明确：caller 提供 Document、下一份 Revision 差异、可选 Document updates。
- Implementation 统一处理默认字段、parent 快照、Revision 创建、`current_revision_id` 更新和内存指针同步。
- 不引入新 Adapter；当前只有一个 GORM implementation，一个 seam 会是假想 seam。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅继续使用 `documentRevisionWithDefaults`，不收拢 `current_revision_id` 推进 | 改动最小 | 不能解决 caller 重复和顺序知识泄漏，Depth 不足 | 否 |
| B | 新增包内 helper，例如 `createCurrentRevisionWithDB(tx, doc, revision, documentUpdates)` | Interface 小，Leverage 高，Locality 好，不改变外部行为 | 需要迁移多个 caller 并补测试 | 是 |
| C | 引入 repository Interface / Adapter | 可测试 seam 明确 | 当前只有 GORM 一个 Adapter，违反“一 adapter 只是假想 seam”，过度设计 | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有 Module：

- 输入：transaction、目标 Document、待创建 Revision、可选 Document updates。
- 行为：
  - 若 Revision 未显式设置 `DocumentID`，使用当前 Document ID。
  - 若 Revision 未显式设置 `ParentRevisionID`，使用写入前 `currentRevisionIDSnapshot(doc)`。
  - 调用 `documentRevisionWithDefaults`。
  - 创建 Revision。
  - 复制 caller 传入的 Document updates，并补入 `current_revision_id`。
  - 更新 Document。
  - 同步 `doc.CurrentRevisionID`。

caller 保留业务差异：

- 手动编辑决定 title / markdown / content / summary。
- Restore/Fork 决定从历史 Revision 复制哪些字段。
- DLP 决定 trace patch 和 redacted markdown。
- Proposal apply 决定 source project、template version、diagram usages、Proposal 状态更新。

### 3.2 选择理由

- Deletion test：如果删除该 Module，`tx.Create`、`current_revision_id` 更新、parent 快照和默认字段知识会重新散落在多个 caller；因此该 Module 能产生真实 Depth。
- Interface 是测试面：通过该 Module 的测试即可覆盖核心不变量，caller 测试聚焦各自业务差异。
- Locality：Revision 推进 bug 后续只需看一个 Implementation。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增私有 current Revision 推进 Module 与单测 | AFK | — | 1,2 | helper 单测 |
| S-2 | 迁移生产 caller | AFK | S-1 | 1,3 | `rg` 检查 + doccreation 测试 |
| S-3 | 核心服务重部署与浏览器冒烟 | AFK | S-2 | 3 | API health + Puppeteer |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 包内私有 Module | 收拢 Revision 创建与 current pointer 推进 |
| 接口 | 无外部 Interface 变化 | HTTP/API/DTO 不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 重建核心服务 | 只覆盖浏览器路径所需服务 |
| 文档 | 任务文档 | 记录重构、验证和闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 外部兼容。

### 6.2 数据结构变更

- 无 schema 变更。
- 继续写入既有 `document_revisions` 与 `documents.current_revision_id`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 是。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| helper 隐式覆盖 caller 显式 parent | Revision 链路错误 | 仅在 `ParentRevisionID == nil` 时填写入前快照 | parent 相关单测 |
| document updates map 被原地修改 | caller 后续逻辑受影响 | helper 内复制 map | helper 单测/代码审查 |
| Proposal apply 状态和 Document 更新顺序改变 | Proposal 状态不一致 | 保持先 Revision + Document，后 Proposal 状态 | Proposal apply 测试 |
| 重部署只覆盖核心服务 | worker runtime 未验证 | 本切片不动 worker，记录验证范围 | compose ps / Puppeteer |

## 9. 回滚方案

### 9.1 回滚条件

- doccreation 测试失败。
- 浏览器冒烟出现 console error 或关键页面无法渲染。
- `current_revision_id` 或 parent Revision 测试出现行为变化。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建核心服务并做浏览器冒烟。

### 9.3 回滚影响

- 回到多个 caller 自己推进 current Revision 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查生产 caller 不再直接手写相关组合逻辑。

### 10.3 冒烟验证

- 重建核心服务：
  - `server`
  - `frontend`
  - `hocuspocus`
  - `decompiler`
  - `plantuml-server`
  - `d2-renderer`
  - `mermaid-renderer`
- 验证：
  - API health。
  - 前端 HTTP 200。
  - Puppeteer 打开 `/`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/diagram-sets`、`/codesets`、`/codesets/new`。
