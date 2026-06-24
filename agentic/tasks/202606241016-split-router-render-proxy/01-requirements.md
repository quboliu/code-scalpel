# 01 需求分析

## 文档信息

- Task ID: 202606241016-split-router-render-proxy
- 需求标题: 拆分 Router 中的图表渲染代理责任
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: `docs/architecture/refactor-scope-2026-06-24.md` API composition root seam

## 1. 需求背景

### 1.1 业务背景

前序切片已经从 `pkg/api/router.go` 拆出 provider builder、LLM adapter、Agent runtime builder。router 仍保留 PlantUML / D2 渲染代理实现，属于纯边缘 HTTP 代理，不是路由组合根应承担的 implementation。

### 1.2 触发原因

用户要求继续推进目录与结构治理。上一轮交付建议下一步拆 render proxy，因为它风险低、边界清晰，可以继续收薄 router。

### 1.3 当前痛点

- `router.go` 仍直接实现 PlantUML/D2 proxy 方法。
- render proxy 的实现依赖 `bytes`、`encoding/hex`、`fmt`、`io` 等 import，让 router 主文件继续携带非路由实现细节。
- render proxy 没有聚焦测试覆盖路由注册与 PlantUML hex 编码约定。

## 2. 目标与非目标

### 2.1 目标

- 把 `/render/plantuml`、`/render/d2` 路由注册迁入独立 render proxy Module。
- 把 `proxyPlantUML`、`proxyD2`、`plantUMLEncode` 从 `router.go` 迁出。
- 增加聚焦测试，覆盖 render proxy 路由注册与 PlantUML 编码约定。
- 保持 HTTP path、method、认证 middleware 与响应行为不变。

### 2.2 非目标

- 不改变 PlantUML/D2 后端地址。
- 不新增 Mermaid proxy。
- 不改 thumbnail renderer。
- 不改部署或 compose。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 `router.go` 不包含图表渲染代理 implementation，以便 HTTP composition root 更容易阅读。
2. 作为后续重构执行者，我希望 render proxy 有独立测试，以便后续替换渲染后端时能保护路由契约。
3. 作为项目负责人，我希望本切片不改变外部行为，以便开发期结构治理可以快速合入。

## 4. 输入与输出

### 4.1 输入

- 用户输入: “继续”。
- 系统输入: 当前 `pkg/api/router.go`。
- 依赖输入: `docs/architecture/refactor-scope-2026-06-24.md`。

### 4.2 输出

- 页面/接口输出: `/api/v1/render/plantuml` 与 `/api/v1/render/d2` 行为保持。
- 数据输出: 无变化。
- 日志/指标输出: 无变化。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api`

### 5.2 涉及接口

- `POST /api/v1/render/plantuml`
- `POST /api/v1/render/d2`

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: route path、method、auth middleware 和 proxy backend URL 不变。
- 时间约束: 小切片，不扩展新渲染后端。
- 兼容性约束: PlantUML 仍使用 `~h` hex URL 形式；D2 仍 POST 到 `http://d2-renderer:3002/render`。
- 安全/权限约束: render routes 继续走 auth middleware。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 路由迁移漏注册 | 前端渲染请求 404 | 低 | 测试断言路由存在 |
| PlantUML 编码方式误改 | PlantUML 渲染失败 | 低 | 测试断言 hex 编码 |
| D2 body 转发方式误改 | D2 渲染失败 | 低 | 原样迁移实现，server build 验证 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Router 不再实现 render proxy | `proxyPlantUML` / `proxyD2` / `plantUMLEncode` 不在 `router.go` | US-1 |
| AC-2 | render proxy 有独立测试 | 测试覆盖路由注册和 PlantUML 编码 | US-2 |
| AC-3 | 行为兼容 | Go 测试与 server build 通过 | US-3 |
| AC-4 | 任务闭环 | 文档、commands、commit、push 完成 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
