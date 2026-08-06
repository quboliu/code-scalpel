# 02 现状分析

## 文档信息

- Task ID: 202606241016-split-router-render-proxy
- 需求标题: 拆分 Router 中的图表渲染代理责任
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go`
- 路由注册: `registerV1Routes` 末尾
- 代理实现: `proxyPlantUML`、`proxyD2`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/router.go` | 当前包含 render proxy 路由注册与实现 | 是 |
| `pkg/diagramsets/thumbnail.go` | 另一个服务端渲染调用路径，用于缩略图 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
POST /api/v1/render/plantuml
  -> auth middleware
  -> Router.proxyPlantUML
  -> plantuml-server /svg/~h<hex>

POST /api/v1/render/d2
  -> auth middleware
  -> Router.proxyD2
  -> d2-renderer /render
```

### 2.2 关键调用说明

- PlantUML 读取 raw request body，hex encode 后拼到 `http://plantuml-server:8080/svg/~h...`。
- D2 读取 raw request body 后重新创建 body，再 POST 到 `http://d2-renderer:3002/render`。
- 两条 route 目前直接在 router 注册，继续使用 `authMiddleware`。

## 3. 当前实现机制

### 3.1 功能行为

- PlantUML 后端不可达时返回 502。
- D2 后端不可达时返回 502。
- 读取请求 body 失败时返回 400。
- D2 创建内部请求失败时返回 500。

### 3.2 关键逻辑

- PlantUML 使用 hex 编码，不使用 deflate/base64。
- D2 代理设置 `Content-Type: text/plain`。

### 3.3 已有保护/约束

- 两条路由均挂 auth middleware。
- `pkg/diagramsets/thumbnail.go` 对缩略图渲染有独立路径，不受本任务影响。

## 4. 已知问题

- router 主文件仍被 render proxy 的实现 import 和函数污染。
- render proxy 没有独立测试保护 route registration。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `pkg/api`

### 5.2 相关接口

- `POST /api/v1/render/plantuml`
- `POST /api/v1/render/d2`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Auth middleware。
- Gin router group。

### 6.2 下游影响

- 前端或其他调用方继续访问相同 render endpoints。
- PlantUML/D2 renderer sidecar 地址保持。

## 7. 现状结论

- 当前方案是否满足需求: 行为满足，但 router composition root 仍有非路由 implementation。
- 主要缺口: render proxy 没有独立 Module 和测试。
- 后续设计重点: 小步迁移，不改后端地址和响应语义。
