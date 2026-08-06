# 05 交付总结与闭环

## 文档信息

- Task ID: 202606241016-split-router-render-proxy
- 需求标题: 拆分 Router 中的图表渲染代理责任
- 日期: 2026-06-24
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 render proxy Module，承载 PlantUML / D2 route registration 与 handler implementation。
- `router.go` 删除 PlantUML/D2 proxy 方法和相关 imports，只保留 `registerRenderProxyRoutes` 调用。
- 新增测试覆盖 PlantUML hex encoding 与 render proxy route registration。

### 2. 为什么这么改

- Render proxy 是边缘 HTTP Adapter，implementation 不应留在 router composition root。
- 迁出后 router 更集中于 service/handler 编排，Locality 更好。
- route table test 固化了两条 render endpoint 的 interface，后续改 renderer backend 时更可控。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/api/router.go` | 修改 | 删除 render proxy implementation，调用 `registerRenderProxyRoutes` |
| `pkg/api/render_proxy.go` | 新增 | 承载 PlantUML/D2 proxy |
| `pkg/api/render_proxy_test.go` | 新增 | 覆盖 route registration 与 PlantUML encoding |
| `agentic/tasks/202606241016-split-router-render-proxy/*` | 新增 | 任务分析、设计、验证、交付与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。
- 详情: renderer backend URL 仍为原硬编码值。

#### 4.2 接口变更

- 是否有: 否。
- 详情: `POST /api/v1/render/plantuml` 与 `POST /api/v1/render/d2` 保持。

#### 4.3 数据变更

- 是否有: 否。
- 详情: 无 schema、缓存或对象存储变更。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，但风险低；本次是同 package 组织迁移。

#### 5.2 回滚方式

- 回退本次 commit，然后重跑 `go test ./pkg/api/...` 与 server build。

### 6. 已知限制

- 未启动真实 PlantUML/D2 sidecar 做 live 请求。
- 未配置化 renderer backend URL。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| Router 不再实现 render proxy | 完成 | proxy 方法已迁入 `render_proxy.go` |
| Render proxy 有独立测试 | 完成 | 新增 route/encoding 测试 |
| 行为兼容 | 完成 | 无 HTTP path、method、配置、数据变更 |
| 验证闭环 | 完成 | Go 测试、server build、diff check 通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `router.go` 不再包含 `proxyPlantUML` / `proxyD2` / `plantUMLEncode` |
| AC-2 | 满足 | `render_proxy_test.go` 覆盖 route registration 与 encoding |
| AC-3 | 满足 | `go test ./pkg/api/...` 与 server build 通过 |
| AC-4 | 满足 | 任务文档与 commands 已落盘，提交推送作为本任务收尾执行 |

### 9. 验证证据汇总

- `go test -count=1 ./pkg/api` 通过。
- `go test ./pkg/api/...` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `git diff --check` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| renderer backend URL 仍硬编码 | 环境差异需要改代码 | 否 | 后续如有多环境需求，再做配置化 |
| 未做 live sidecar 验证 | 本轮只验证代码迁移 | 否 | 涉及渲染行为改动时再启动 sidecar 做症状级验证 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 开发期可合入。
- 发布条件: 本地测试与 build 已通过。
- 灰度建议: 不需要灰度；无 contract 变化。
- 监控观察点: `/render/plantuml` 与 `/render/d2` 的 400/502 比例。

### 12. 后续待办

- 继续收口 `router.go` 中的 service/handler creation。
- 或转入 Graph read-model seam 切片。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
