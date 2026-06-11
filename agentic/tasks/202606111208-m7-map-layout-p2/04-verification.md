# 04 验证说明

## 文档信息

- Task ID: 202606111208-m7-map-layout-p2
- 需求标题: M7 地图级确定性布局 P2
- 日期: 2026-06-11
- 负责人: Codex

## 1. 验证范围

- Graph API 响应形态与 L1 communities DTO。
- layout 增量局部重排未受影响社区坐标不变。
- worker 增量写入后暂存变更统计，供成功 hook 触发增量布局。
- V2 React Flow 预计算坐标消费、L1/L2/L3 构图、降级提示与前端构建。

## 2. 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 构建 | `GOCACHE=/tmp/go-build-cache-m7-p2 go build ./...` | 通过 |
| Go 全量测试 | `GOCACHE=/tmp/go-build-cache-m7-p2 go test ./...` | 通过 |
| 前端依赖安装 | `npm ci --no-audit --no-fund` | 通过 |
| 前端类型检查 | `npx tsc --noEmit` | 通过 |
| 前端生产构建 | `npm run build` | 通过，存在既有 lint warnings |

## 3. 失败与修复记录

- 首次 `go build ./...` 失败：Neo4j driver `ResultWithContext` 没有 `Close` 方法。处理：删除新增查询里的 `cursor.Close(ctx)`。
- 首次 `go test ./...` 失败：增量布局组合仍用当前全量社区编号判断 affected，导致未受影响社区被误判。处理：已有节点优先使用上一版 `community_id` 判定受影响状态，未受影响节点完全复用上一版坐标。

## 4. 关键测试证据

- `pkg/api/graph/layout_response_test.go`: 验证 graph 响应顶层 layout 字段与 L1 communities JSON 形态。
- `pkg/graph/layout/layout_test.go`: `TestComputeIncrementalPreservesUnaffectedCommunityCoordinates` 验证未受影响社区坐标不变。
- `pkg/worker/incremental_executor_test.go`: `TestWriteIRIncrementalForRunStoresLayoutChangeStats` 验证 worker 保存增量变更统计。

## 5. 验证结论

本次 P2 代码与测试已通过用户要求的 Go/Web 构建与测试门禁。未执行 docker、git 或 live 前端症状级验证；P3 最大项目 perf 实跑前仍需在真实服务环境验证帧率、降级命中率与按社区数据完整性。
