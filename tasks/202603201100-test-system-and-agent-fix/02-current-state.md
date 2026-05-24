# 现状分析

## Agent Engine Bug

### 问题位置
`pkg/agent/engine.go` 第 162-202 行 `executeStrategy()` 和第 204-268 行 `executeFreeForm()`

### 问题描述
1. **无 panic 恢复**：后台 goroutine 无 `defer/recover`，任何 panic 都会导致 session 永久停留在 running
2. **SetRunning 失败未回收**：第 166-169 行，SetRunning 失败后直接 return，session 停留在 pending
3. **context 超时未兜底**：虽然 context 超时会导致后续调用失败，但如果恰好在某些边界情况下（如 goroutine 执行完工具步骤循环后、synthesis 调用前），context 已过期但未触发错误处理

### 根因推测
onboarding session (`4d7d8d47`) 的情况：
- status=running, step_count=0 → SetRunning 成功了，但第一个工具步骤之前或期间出错
- 可能是 Neo4j 工具执行 panic 或 synthesizer 调用 panic

## 测试现状

### 后端 Go 测试
| 模块 | 测试文件数 | 测试覆盖情况 |
|------|-----------|-------------|
| pkg/analyzer/golang | 7 | 分析器核心逻辑，覆盖较好 |
| pkg/agent | 1 | 仅 engine_test.go，使用 mock |
| pkg/rag | 1 | reranker 单元测试 |
| pkg/api | 0 | **完全无测试** |
| pkg/worker | 0 | **完全无测试** |
| pkg/queue | 0 | **完全无测试** |
| pkg/graph | 0 | **完全无测试** |
| pkg/storage | 0 | **完全无测试** |
| internal | 0 | **完全无测试** |
| cmd | 0 | **完全无测试** |

### 前端测试
| 模块 | 测试文件数 | 覆盖情况 |
|------|-----------|---------|
| lib/api | 1 | API 工具函数 |
| lib/graph-types | 1 | 图谱类型工具 |
| stores/auth | 1 | 认证状态管理 |
| components | 0 | **完全无测试** |
| pages | 0 | **完全无测试** |

### 完全缺失的测试类型
- E2E 端到端流程测试
- API 端点集成测试
- 数据库集成测试
- Worker 集成测试
- CLI 测试
- 性能基准测试
