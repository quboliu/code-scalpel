# 04 部署与验证

## 文档信息

- Task ID: `202603100322-observability-worker-pool-metrics`
- 需求标题: 将 worker 池指标接入 observability 页面
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- Go 编译验证：
  - `docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/observability ./pkg/api ./cmd/server`
  - 通过
- Frontend 生产构建：
  - `cd web/app && npm run build`
  - 通过

## 2. 单元测试

- 本次涉及包没有现成 `_test.go`
- 已通过 `go test` 完成编译级验证
- 前端已通过 Next.js 类型检查与 production build

## 3. 集成测试

- 重建并重启：
  - `docker compose -f deployments/docker-compose.yml up -d --build server frontend`
- 健康检查：
  - `http://localhost:8080/ready` 返回 `ready`
  - `http://localhost:3000/observability` 返回 `HTTP/1.1 200 OK`

## 4. 核心场景冒烟验证

### 4.1 API 返回结构验证

- 管理员登录成功后，请求：
  - `GET /api/v1/observability/overview`
- 实际响应已包含：
  - `generated_at`
  - `worker_pools`
  - `metrics`
- 样例结果：
  - `go`: `pool_size=2`, `busy=0`, `target=2`, `queue_depth=0`, `available=true`
  - `java`: `pool_size=1`, `busy=0`, `target=1`, `queue_depth=0`, `available=false`
  - `rust`: `pool_size=1`, `busy=0`, `target=1`, `queue_depth=0`, `available=false`

### 4.2 页面渲染验证

- `/observability` 页面生产构建通过
- 页面入口可访问
- 前端已接入 `worker_pools` 类型与渲染逻辑

### 4.3 降级验证

- Java / Rust 当前返回 `available=false`
- API 仍返回完整结构，页面不会因单语言指标暂缺而报错
- 说明降级逻辑符合设计预期

## 5. 部署步骤记录

1. 补充 observability 变更文档
2. 新增后端 `worker_pools` DTO 与聚合逻辑
3. 新增前端类型、页面卡片与文案
4. 执行 Go 编译验证
5. 执行前端 production build
6. 重建并重启 `server` 与 `frontend`
7. 用真实登录态请求 observability overview 验证响应

## 6. 实际验证结果

- `AC-1` 通过
- `AC-2` 通过
- `AC-3` 通过
- `AC-4` 通过
