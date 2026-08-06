# 04 部署与验证

## 文档信息

- Task ID: 202606240912-split-router-agent-runtime-builder
- 需求标题: 拆分 Router 中的 Agent runtime 装配责任
- 日期: 2026-06-24
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Server build | `go build -o /tmp/code-scalpel-server ./cmd/server` | 通过 | 验证 `cmd/server` 可编译 |
| 补丁格式 | `git diff --check` | 通过 | 无 whitespace error |
| Go 格式化 | `gofmt -w pkg/api/router.go pkg/api/agent_runtime_builder.go` | 通过 | 格式化本次 Go 改动 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| API package | `go test ./pkg/api/...` | 通过 | 覆盖 API 包整体 |
| Agent package | `go test ./pkg/agent/...` | 通过 | 覆盖 Agent runtime / tools / contextmanager |
| 关键 surface 子集 | `go test -count=1 ./pkg/api ./pkg/api/agent ./pkg/api/cody ./pkg/api/routine ./pkg/api/graph ./pkg/api/drawchat ./pkg/api/doccreation` | 通过 | 非缓存验证 runtime wiring 相关包 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 外部依赖集成 | 未执行 | 不适用 | 本切片无 HTTP contract、数据库 schema 或部署行为变化 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| Router 编译 | `registerV1Routes` 可调用 runtime builder | `go test ./pkg/api` 通过 | 是 |
| Agent / Cody / Routine / QA / Draw / Doc wiring 编译 | builder deps 与 handler 注册签名匹配 | 非缓存关键 surface 子集测试通过 | 是 |
| Server 编译 | `cmd/server` 能完整链接所有 imports | `go build` 通过 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 本任务仅做代码组织迁移和本地验证。

## 6. 实际验证结果

### 6.1 成功项

- `pkg/api/router.go` 从 646 行降到 448 行。
- 新增 `pkg/api/agent_runtime_builder.go`，承载 Agent runtime、ToolRegistry、Routine、QA、Draw/Cody/Doc 注入。
- `fileTreeAdapter` 从 router 迁入 runtime builder 文件。
- `go test ./pkg/api/...` 通过。
- `go test ./pkg/agent/...` 通过。
- `go test -count=1` 关键 surface 子集通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `git diff --check` 通过。

### 6.2 失败项

- 首次 `go test ./pkg/api` 失败，原因是迁移后 `router.go` 遗留未使用的 `routineapi` import；已删除并复跑通过。

### 6.3 无法验证项

- 原因: 未启动真实 API server、Neo4j、LLM provider 或 Routine scheduler。
- 风险: 真实运行时 agent tool 调用、Routine 后台调度、QA SSE 未做 live 级验证。
- 替代验证: 本切片不改运行时行为，用 Go 测试、关键 surface 子集非缓存测试与 server build 覆盖迁移风险。

## 7. 验证证据

- 输出: `go test ./pkg/api/...` 全部通过。
- 输出: `go test ./pkg/agent/...` 全部通过。
- 输出: `go test -count=1 ./pkg/api ./pkg/api/agent ./pkg/api/cody ./pkg/api/routine ./pkg/api/graph ./pkg/api/drawchat ./pkg/api/doccreation` 通过。
- 输出: `go build -o /tmp/code-scalpel-server ./cmd/server` 退出码 0。
- 输出: `git diff --check` 退出码 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。此任务无部署动作，已满足结构迁移所需的本地构建与测试验证。
- 是否存在阻塞: 否。
