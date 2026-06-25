# 03 方案设计

## 文档信息

- Task ID: 202606251257-doccreation-agent-request-context
- 需求标题: 收拢 Doc Agent request context
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 提高 `prepareDocAgentRequest` 的 Depth。
- 复用 Plan generation context，减少重复读取规则。
- 保持 Doc Agent runner Interface 不变。
- 不引入假想 Adapter。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | request 路径继续浅，规则重复 | 否 |
| B | 新增 Doc Agent request context Module | 集中上下文读取，保持 request Interface 不变 | 需要新增私有结构 | 是 |
| C | 合并 Doc Agent request 和 Proposal draft | 复用最大 | 两者输出语义不同，容易让 Module 变胖 | 否 |

## 3. 最终方案

### 3.1 新增 request context

新增包内私有 `docAgentRequestContext`：

- `plan`
- `doc`
- `currentRevision`
- `sourceProjectIDs`
- `template`
- `diagramSetIDs`

新增 `prepareDocAgentRequestContextWithDB(db, userID, planID)`：

1. 查 owned Plan。
2. 复用 `preparePlanGenerationContextWithDB` 读取 source projects、plan template 和 diagram refs。
3. 准备 Doc Agent request Document：有 target Document 读取 owned Document 和 current Revision；无 target Document 构造临时空 Document。
4. template 优先使用 Plan template；Plan 无 template 时 fallback 到 Document bound template。
5. 从 diagram refs 派生 diagram set IDs。

### 3.2 request 装配

新增 `docAgentRequestFromContext(userID, context)`：

- 保持 `DocAgentRequest` 字段不变。
- operation type 继续由 Plan operation intent 派生。

### 3.3 保持外部 Interface

`prepareDocAgentRequest(userID, planID)` 签名不变，只调用 context Module 后装配 request。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 request context Module | AFK | — | 1,2 | agent request tests |
| S-2 | 迁移 `prepareDocAgentRequest` | AFK | S-1 | 1,2,3 | doccreation tests |
| S-3 | 回归验证和后端重启 | AFK | S-2 | 3 | API/agent tests + health |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `agent_request.go` | 新增 context Module 并简化 request 准备 |
| 测试 | 复用既有 agent request / generation tests | 覆盖 template fallback、runner request、current Revision |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无外部 HTTP/API/DTO 变更。
- `DocAgentRequest` 不变。
- 包内私有 Interface 新增。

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
| no target Document 输入变化 | create Plan 的 agent prompt 异常 | 保留临时空 Document 构造 | request Document |
| template fallback 错误 | 写作范式缺失 | 既有 fallback 测试 | Template.ID |
| diagram IDs 缺失 | 绘图上下文缺失 | 复用 diagram refs 派生 IDs | DiagramSetIDs |

## 9. 回滚方案

### 9.1 回滚条件

- agent request 测试失败。
- GeneratePlan runner request 行为不一致。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。

### 9.3 回滚影响

- 回到 `prepareDocAgentRequest` 直接读取所有上下文细节的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 `prepareDocAgentRequest` 是否只调用 context Module 和 request assembler。

### 10.3 冒烟验证

- 后端运行代码变更，验证通过后重建 `server` 并检查 API health。
