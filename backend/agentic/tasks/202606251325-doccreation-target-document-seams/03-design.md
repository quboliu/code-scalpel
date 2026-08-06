# 03 方案设计

## 文档信息

- Task ID: 202606251325-doccreation-target-document-seams
- 需求标题: 明确 Plan target Document 的只读与持久化 Seam
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化 target Document Module。
- 让 Interface 名称表达 side effect。
- 保持外部 Interface 和行为不变。
- 用测试锁住只读路径不写库。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | 读写 Seam 继续模糊 | 否 |
| B | 只给现有函数改名 | 改动小 | tuple 返回和规则仍散 | 否 |
| C | 新增 target Document 上下文结构 + preview/materialize 两个 Interface | 语义清楚，Locality 好 | 需要调整两个调用点 | 是 |
| D | 合并 preview 和 materialize 为一个带 mode 参数的函数 | 少一个函数 | mode 变成隐式分支，Interface 更难读 | 否 |

## 3. 最终方案

### 3.1 target Document 上下文

新增包内私有结构：

- `planTargetDocument`
  - `doc`
  - `currentRevision`

### 3.2 只读 preview Interface

新增或改名为：

- `previewPlanTargetDocumentWithDB(db, userID, plan)`

语义：

1. Plan 无 target 时返回 transient Document。
2. 不创建 Document。
3. 不创建 Revision。
4. 不更新 Plan。
5. Plan 有 target 时读取 owned Document 与 current Revision。

### 3.3 持久化 materialize Interface

新增或改名为：

- `materializePlanTargetDocumentWithDB(tx, userID, plan)`

语义：

1. Plan 无 target 时创建 Document 和初始 Revision，并更新 Plan target/status。
2. Plan 有 target 时读取 owned Document/current Revision，并更新 Plan status。
3. 只在 GeneratePlan 事务路径使用。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 target Document 上下文结构 | AFK | — | 1 | 单包测试 |
| S-2 | 拆出 preview/materialize Interface | AFK | S-1 | 1,2,3 | agent request / GeneratePlan tests |
| S-3 | 补只读路径无写库测试 | AFK | S-2 | 2 | DB count + Plan reload |
| S-4 | 后端回归和运行态验证 | AFK | S-3 | 1,2,3 | Go tests + health + browser smoke |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | target Document Module | 新增上下文结构和两个明确 Interface |
| 代码 | agent request context | 改用 preview Interface |
| 代码 | Plan Proposal draft | 改用 materialize Interface |
| 测试 | agent request 测试 | 补无写库断言 |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无外部 HTTP/API/DTO 变更。
- 包内私有 Interface 调整。

### 6.2 数据结构变更

- 无 schema 变更。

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
| preview 路径误写库 | 产生幽灵草稿 | 新增无写库测试 | Document / Revision count |
| materialize 路径漏更新 Plan | GeneratePlan 状态错误 | 保留现有 GeneratePlan 测试 | Plan status / target |
| 迁移返回结构漏 currentRevision | Agent 或 Proposal 缺上下文 | 单包和相关包测试 | CurrentRevision assertions |

## 9. 回滚方案

### 9.1 回滚条件

- doccreation 测试失败。
- server 编译失败。
- 运行态 health 或浏览器冒烟失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建并检查后端服务。

### 9.3 回滚影响

- 回到两个 `prepare` 函数的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 preview/materialize 调用点。

### 10.3 冒烟验证

- 重建 `server`。
- 检查 API health。
- 真实 Chromium `/workbench/doc` console error 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 doccreation 内部 target Document Module 与测试。
- 需补充事项: 无。
