# 03 方案设计

## 文档信息

- Task ID: 202606241016-split-router-render-proxy
- 需求标题: 拆分 Router 中的图表渲染代理责任
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 把 render proxy 的 route registration 与 handler implementation 从 router 主文件分离。
- 保持 package 内部未导出 seam，不新增公共 API。
- 用聚焦测试覆盖 render proxy 的 interface：route path/method 与 PlantUML 编码。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 同 package 新增 `render_proxy.go` + `registerRenderProxyRoutes` | 改动小、无公共接口扩散、router 变薄 | 后端 URL 仍硬编码 | 是 |
| B | 新建 `pkg/api/renderproxy` 子包 | seam 更明显 | 需要暴露 Router 或 handler deps，当前过重 |
| C | 顺手改成可配置 renderer endpoints | 更灵活 | 涉及配置和部署语义，不适合本切片 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `pkg/api/render_proxy.go`。
- 将 `proxyPlantUML`、`proxyD2`、`plantUMLEncode` 迁入新文件。
- 新增 `registerRenderProxyRoutes(rg, authMiddleware)`，由 router 主流程调用。
- 新增 `render_proxy_test.go`，测试路由注册与 PlantUML hex 编码。

### 3.2 选择理由

- render proxy 是独立边缘 adapter，迁入单独文件可以提升 router Locality。
- 仍留在 `pkg/api` 内，避免为了两条 route 暴露过早 interface。
- 路由注册测试直接把 interface 固化为 path/method，不需要启动真实 PlantUML/D2 sidecar。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 抽出 render proxy 文件 | AFK | — | US-1、US-3 | `go test ./pkg/api` |
| S-2 | 增加 render proxy 测试 | AFK | S-1 | US-2 | `go test ./pkg/api` |
| S-3 | 验证、文档、提交推送 | AFK | S-1、S-2 | US-3 | Go 测试、server build、git push |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Render proxy Module | 从 router 迁出 PlantUML/D2 proxy |
| 测试 | Render proxy route/encoding test | 覆盖路由注册与 hex 编码 |
| 接口 | 无 | HTTP path/method 不变 |
| 配置 | 无 | 后端地址不变 |
| 部署 | 无 | 不改变 compose |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无变化。
- 请求: 无变化。
- 响应: 无变化。
- 兼容性: 保持。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 保持。
- 前端兼容: 无影响。
- 数据兼容: 无影响。
- 部署兼容: 无影响。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| route 未注册 | 前端 render 失败 | 测试 route table | 404 / render errors |
| auth middleware 漏挂 | 访问控制变化 | register 方法继续接收 authMiddleware | 401/200 行为 |
| 后端地址误改 | renderer 不可达 | 原样迁移字符串 | 502 日志 |

## 9. 回滚方案

### 9.1 回滚条件

- Go 测试或 server build 失败且无法在本切片内修复。
- 发现 render endpoint 行为漂移。

### 9.2 回滚步骤

1. 回退本次 commit。
2. 重新运行 `go test ./pkg/api/...` 和 server build。
3. 若继续推进，缩小为只迁移 handler 或只补测试。

### 9.3 回滚影响

- 仅影响代码组织；不涉及数据、配置或部署。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server ./cmd/server`

### 10.2 测试验证

- `go test ./pkg/api`
- `go test ./pkg/api/...`

### 10.3 冒烟验证

- 本切片不启动 renderer sidecar；用 route table test 和 build 验证迁移风险。

### 10.4 监控观察点

- `/api/v1/render/plantuml` 502/400 比例。
- `/api/v1/render/d2` 502/400 比例。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只拆 render proxy 和测试，不改 renderer 后端。
- 需补充事项: 后续可再考虑 renderer endpoint 配置化，但不在本任务做。
