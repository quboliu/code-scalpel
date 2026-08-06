# 04 部署与验证

## 文档信息

- Task ID: 202606241016-split-router-render-proxy
- 需求标题: 拆分 Router 中的图表渲染代理责任
- 日期: 2026-06-24
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Server build | `go build -o /tmp/code-scalpel-server ./cmd/server` | 通过 | 验证 server 可完整链接 |
| 补丁格式 | `git diff --check` | 通过 | 无 whitespace error |
| Go 格式化 | `gofmt -w pkg/api/router.go pkg/api/render_proxy.go pkg/api/render_proxy_test.go` | 通过 | 格式化本次 Go 改动 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| API package | `go test ./pkg/api` | 通过 | 覆盖新增 render proxy 测试 |
| API package 非缓存 | `go test -count=1 ./pkg/api` | 通过 | 确认新增测试实际执行 |
| API package 全量 | `go test ./pkg/api/...` | 通过 | 覆盖 API 子包 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| PlantUML / D2 sidecar 集成 | 未执行 | 不适用 | 本切片不启动 renderer sidecar |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| PlantUML 编码 | `plantUMLEncode` 输出 hex 字符串 | `TestPlantUMLEncodeUsesHex` 通过 | 是 |
| Render route 注册 | `POST /api/v1/render/plantuml` 与 `POST /api/v1/render/d2` 存在 | `TestRegisterRenderProxyRoutes` 通过 | 是 |
| Server 编译 | render proxy 迁移后 server 仍可编译 | `go build` 通过 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 本任务仅做代码组织迁移和本地验证。

## 6. 实际验证结果

### 6.1 成功项

- `pkg/api/router.go` 从 448 行降到 386 行。
- 新增 `pkg/api/render_proxy.go` 承载 PlantUML/D2 proxy 和 route registration。
- 新增 `pkg/api/render_proxy_test.go` 覆盖 route registration 与 PlantUML hex encoding。
- `go test -count=1 ./pkg/api` 通过。
- `go test ./pkg/api/...` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `git diff --check` 通过。

### 6.2 失败项

- 无。

### 6.3 无法验证项

- 原因: 本切片没有启动 PlantUML / D2 renderer sidecar。
- 风险: 真实 sidecar 不可达或返回异常时的 live 行为未在本轮观察。
- 替代验证: 代码原样迁移；route table test、encoding test、API tests、server build 覆盖迁移风险。

## 7. 验证证据

- 输出: `go test -count=1 ./pkg/api` 通过。
- 输出: `go test ./pkg/api/...` 通过。
- 输出: `go build -o /tmp/code-scalpel-server ./cmd/server` 退出码 0。
- 输出: `git diff --check` 退出码 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。此任务无部署动作，已满足结构迁移所需的本地测试和构建验证。
- 是否存在阻塞: 否。
