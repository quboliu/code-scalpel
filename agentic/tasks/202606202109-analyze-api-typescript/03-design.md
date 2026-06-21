# 03 方案设计

## 文档信息

- Task ID: 202606202109-analyze-api-typescript
- 需求标题: 让 analyze API 端到端接受 typescript
- 日期: 2026-06-20
- 负责人: Claude Opus 4.8 (1M context)
- 级别: **P（公共接口变更：analyze API 请求契约加宽）**

## 1. 设计目标

- 在 analyze API 入口接受 `typescript`，复用既有 worker-ts 路由链（root-cause 真接线）。
- 不丢功能：六种既有语言路由/校验零退化。
- 最小必要改动，不擅自扩大范围。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅把 `typescript` 加进 analyze + project 两处 oneof 校验，复用既有 worker-ts 路由链 | 改动最小；根因（缺口就在校验层）；向后兼容；零下游改动 | 无 | **采用** |
| B | A + 同时加 `javascript` 进 oneof | 表面覆盖纯 JS 项目 | 无 `LANGUAGE=javascript` worker → 孤儿 job footgun；与现状路由不闭环 | 否 |
| C | 在 router/registry 把 `typescript` 也注册成键（不依赖 engine flag） | 容错 worker 漏设 flag | 偏离既有 java-jdt / rust-analyzer 引擎变体范式；compose 已设 flag，无实际收益；扩大改动面 | 否 |

## 3. 最终方案

### 3.1 方案说明

采用方案 A。改动点（决策级）：

1. **analyze 请求校验加宽**：`CreateJobRequest.Language` 的 oneof 增加 `typescript`。
2. **项目创建校验加宽**：`CreateProjectRequest.Language` 的 oneof 增加 `typescript`（使 TS 项目可带正确 language 标签创建）。
3. **CLI 帮助文案一致性**：`--language` flag 帮助串列出 typescript。

下游（queue 频道、worker 注册、引擎 flag、router 解析、Dequeue、analyzer、compose `worker-ts-runtime`）**全部已支持 typescript，不改**。

### 3.2 选择理由

- 现状分析证实唯一缺口在校验层；加宽 oneof 即闭合端到端链路。
- 不加 javascript：无对应 worker，避免孤儿 job（见 02 第 4 节）。
- 不动 router/registry：既有「引擎变体键 + flag」范式（java-jdt / java-sootup / rust-analyzer / typescript-tsc）一致，compose 已设 `CS_TYPESCRIPT_ENGINE=true`，无需改。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | analyze + project oneof 加 typescript | AFK | — | 用户故事 1/2 | go test 校验 typescript 通过、非法值仍拒绝 |
| S-2 | CLI 帮助文案一致性 | AFK | — | — | go build |

（单薄切片即可端到端打通；无需厚切片。）

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 接口 | `CreateJobRequest.Language` oneof 增 `typescript` | analyze API 接受 typescript |
| 接口 | `CreateProjectRequest.Language` oneof 增 `typescript` | TS 项目可创建 |
| 代码 | CLI `--language` 帮助串 | 列出 typescript |
| 测试 | 新增 DTO 校验测试 | 断言 typescript 接受、非法值拒绝、go/...六语言仍接受 |
| 配置/部署/proto | 无 | 下游已支持；proto language 为自由 string |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径：`POST /api/v1/projects/:id/analyze`
- 请求：`CreateJobRequest.language` 接受值由 `{go,java,python,c,cpp,rust}` 加宽为 `{go,java,python,c,cpp,rust,typescript}`。
- 响应：不变。
- 兼容性：**加宽**，向后兼容——原先被接受的值全部仍接受，仅新增接受 typescript。
- 关联：`POST /api/v1/projects`（`CreateProjectRequest.language`）同步加宽。

### 6.2 数据结构变更

- 无。`models.Job.Language` / `models.Project.Language` 均为自由 string，proto `language` 亦为 string。

### 6.3 配置变更

- 无。`worker-ts-runtime` 已配 `LANGUAGE=typescript` + `CS_TYPESCRIPT_ENGINE=true`。

## 7. 兼容性影响

- 向后兼容：是（仅加宽枚举）。
- 前端兼容：前端创建项目下拉暂无 typescript 选项；不影响既有；TS 项目可经 API 直接创建。前端下拉作为 follow-up。
- 数据兼容：无 schema 变更。
- 部署兼容：无需新增/改动部署；既有 worker-ts 即可认领。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 公共接口契约变更 | 低（加宽，向后兼容） | 仅增不减；新增测试覆盖 | analyze API 4xx 比例 |
| 误把 javascript 纳入致孤儿 job | 中 | 本任务明确不加 javascript | `job_ready_javascript` 无监听；job pending 时长 |
| worker-ts 漏设 `CS_TYPESCRIPT_ENGINE` 致 Resolve 返回 nil | 低（compose 已设） | 不改范式；部署清单已含 flag | worker 启动日志 "unsupported language" |
| TS job 无 worker 在线时积压 | 低 | worker-ts-runtime 默认随栈启动 | `codescalpel_worker_job_queue_depth{language="typescript"}`、job pending 数 |

## 9. 回滚方案

### 9.1 回滚条件

- analyze/project API 出现非预期 4xx/5xx 抬升，或 TS job 异常积压且定位到本次改动。

### 9.2 回滚步骤

1. `git revert` 本任务 commit（或还原 `dto.go` 两处 oneof 去掉 `typescript`）。
2. 重新 `go build ./...`。
3. 重新部署 server（worker 无需动）。

### 9.3 回滚影响

- 回滚后 analyze API 重新拒绝 typescript，TS 项目无法经 API 触发；既有六语言不受影响。回滚是纯加宽的逆操作，无数据迁移、无副作用。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`。

### 10.2 测试验证

- `go test ./pkg/api/job/... ./pkg/api/project/... ./pkg/analyzer/...`。
- 新增 DTO 校验单测：typescript 接受、`go` 等仍接受、非法值（如 `ruby`/空）被拒。

### 10.3 冒烟验证

- 真 live 冒烟（建 TS 项目 → analyze → 看 job 被 worker-ts 认领完成）依赖 docker 栈，**本 worktree 不跑**（纪律：worktree 内绝不 compose）。冒烟在主栈由后续步骤执行，本任务交付 build + test 级证据并标注此边界。

### 10.4 监控观察点

- analyze API 状态码分布（4xx 不应因本改动抬升）。
- `codescalpel_worker_job_queue_depth{language="typescript"}` 与 typescript job pending 时长。
- worker-ts 启动日志无 "unsupported language"。

## 11. 设计结论

- 是否可实施：是。
- 实施边界：仅 `pkg/api/job/dto.go`、`pkg/api/project/dto.go`、`cmd/cli/platform.go` + 新增校验测试；下游不动。
- 需补充事项：前端项目创建下拉加 typescript（后续 follow-up，超出后端范围）；live 冒烟在主栈执行。
